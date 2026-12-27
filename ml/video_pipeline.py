"""Phase 4 video testing & reusable inference pipeline for Foundry PPE Safety Monitor.

Runs:
1. COCO pretrained YOLO person detector + ByteTrack for steady worker IDs.
2. Fine-tuned 10-class PPE YOLO detector (`.pt` or `.onnx`).
3. Body-part matching with ``unknown``-safe state logic (`ml.ppe_rules`).
4. Temporal confirmation + per-worker/per-item cooldown.
5. Annotated video export, timestamped violation snapshots, and JSON metrics report.

Example:
    python -m ml.video_pipeline \
        --source path/to/foundry_clip.mp4 \
        --ppe-model weights/best_ppe.pt \
        --output-dir runs/phase4_video_test
"""

from __future__ import annotations

import argparse
import json
import re
import time
from collections import Counter, defaultdict
from dataclasses import asdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import cv2
import numpy as np
from ultralytics import YOLO

from .ppe_rules import (
    CLASS_NAMES,
    ITEM_LABELS,
    PPE_ITEMS,
    PPEDetection,
    TrackedPerson,
    ViolationEvent,
    ViolationRuleEngine,
    WorkerAssessment,
    assess_workers,
)

# BGR colors for OpenCV drawing
COLOR_OK = (60, 190, 80)       # Green
COLOR_MISSING = (45, 55, 230)  # Red
COLOR_UNKNOWN = (30, 175, 240) # Amber
COLOR_TEXT_BG = (24, 24, 28)
COLOR_WHITE = (245, 245, 245)


def _slugify(value: str) -> str:
    return re.sub(r"[^a-zA-Z0-9_-]+", "_", value.strip()).strip("_").lower() or "cam"


def _draw_label(
    frame: np.ndarray,
    text: str,
    x: int,
    y: int,
    bg_color: Tuple[int, int, int],
    text_color: Tuple[int, int, int] = COLOR_WHITE,
    font_scale: float = 0.52,
    thickness: int = 1,
) -> None:
    font = cv2.FONT_HERSHEY_SIMPLEX
    (tw, th), baseline = cv2.getTextSize(text, font, font_scale, thickness)
    h, w = frame.shape[:2]
    x = max(0, min(x, max(0, w - tw - 8)))
    y = max(th + baseline + 4, min(y, h - 2))
    cv2.rectangle(frame, (x, y - th - baseline - 4), (x + tw + 8, y + 2), bg_color, -1)
    cv2.putText(
        frame,
        text,
        (x + 4, y - baseline),
        font,
        font_scale,
        text_color,
        thickness,
        cv2.LINE_AA,
    )


def annotate_frame(
    frame: np.ndarray,
    assessments: Sequence[WorkerAssessment],
    ppe_detections: Sequence[PPEDetection],
    required_items: Sequence[str] = PPE_ITEMS,
    fps: float = 0.0,
    frame_index: int = 0,
    confirmed_count: int = 0,
    active_streaks: Optional[Dict[Tuple[int, str], float]] = None,
    camera_name: str = "Video Test",
    zone: str = "",
) -> np.ndarray:
    """Return a copy of ``frame`` annotated with worker IDs, PPE boxes, and status HUD."""
    canvas = frame.copy()

    # 1. Draw individual PPE detections (thin boxes with class name + confidence).
    for det in ppe_detections:
        x1, y1, x2, y2 = [int(round(v)) for v in det.box]
        color = COLOR_MISSING if det.is_negative else COLOR_OK
        cv2.rectangle(canvas, (x1, y1), (x2, y2), color, 1)
        _draw_label(
            canvas,
            f"{det.class_name} {det.conf:.2f}",
            x1,
            y1 - 2,
            color,
            font_scale=0.44,
        )

    # 2. Draw tracked workers with steady ByteTrack ID and concise PPE summary.
    for worker in assessments:
        x1, y1, x2, y2 = [int(round(v)) for v in worker.box]
        status = worker.overall_status(required_items)
        if status == "missing":
            color = COLOR_MISSING
            missing = worker.missing_items(required_items)
            tag = f"ID {worker.track_id} | MISS: {','.join(missing)}"
            if active_streaks:
                max_dur = max(
                    (active_streaks.get((worker.track_id, item), 0.0) for item in missing),
                    default=0.0,
                )
                if max_dur > 0.0:
                    tag += f" ({max_dur:.1f}s)"
        elif status == "unknown":
            color = COLOR_UNKNOWN
            unknown = worker.unknown_items(required_items)
            tag = f"ID {worker.track_id} | UNK: {len(unknown)}"
        else:
            color = COLOR_OK
            tag = f"ID {worker.track_id} | ALL PPE OK"

        cv2.rectangle(canvas, (x1, y1), (x2, y2), color, 2)
        _draw_label(canvas, tag, x1, max(20, y1 - 18), color, font_scale=0.52)

    # 3. Top-left compact HUD banner.
    header = f"{camera_name}" + (f" ({zone})" if zone else "")
    hud_lines = [
        header,
        f"Frame: {frame_index} | FPS: {fps:.1f} | Workers: {len(assessments)}",
        f"Confirmed Violations: {confirmed_count}",
    ]
    font = cv2.FONT_HERSHEY_SIMPLEX
    pad = 8
    line_h = 20
    box_w = max(cv2.getTextSize(line, font, 0.52, 1)[0][0] for line in hud_lines) + pad * 2
    box_h = line_h * len(hud_lines) + pad * 2
    overlay = canvas.copy()
    cv2.rectangle(overlay, (10, 10), (10 + box_w, 10 + box_h), COLOR_TEXT_BG, -1)
    cv2.addWeighted(overlay, 0.72, canvas, 0.28, 0, canvas)
    for i, line in enumerate(hud_lines):
        cv2.putText(
            canvas,
            line,
            (10 + pad, 10 + pad + 14 + i * line_h),
            font,
            0.52,
            COLOR_WHITE,
            1,
            cv2.LINE_AA,
        )

    return canvas


def save_violation_snapshot(
    annotated_frame: np.ndarray,
    event: ViolationEvent,
    snapshots_dir: Path,
) -> Path:
    """Stamp metadata onto the evidence frame and save as JPEG."""
    snapshots_dir.mkdir(parents=True, exist_ok=True)
    snap = annotated_frame.copy()
    h, w = snap.shape[:2]

    wall_ts = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
    item_label = ITEM_LABELS.get(event.item, event.item)
    stamp = (
        f"VIOLATION: Missing {item_label} | Worker ID {event.track_id} | "
        f"Conf {event.confidence:.2f} | Dur {event.duration_sec:.1f}s"
    )
    meta = (
        f"{event.camera_name or 'Camera'}"
        + (f" - {event.zone}" if event.zone else "")
        + f" | Video t={event.timestamp_sec:.1f}s | {wall_ts}"
    )

    cv2.rectangle(snap, (0, max(0, h - 56)), (w, h), COLOR_MISSING, -1)
    cv2.putText(snap, stamp, (12, h - 32), cv2.FONT_HERSHEY_SIMPLEX, 0.56, COLOR_WHITE, 2, cv2.LINE_AA)
    cv2.putText(snap, meta, (12, h - 10), cv2.FONT_HERSHEY_SIMPLEX, 0.48, COLOR_WHITE, 1, cv2.LINE_AA)

    cam_slug = _slugify(event.camera_name or "cam")
    filename = f"t{event.timestamp_sec:07.2f}s_{cam_slug}_id{event.track_id}_{event.item}.jpg"
    out_path = snapshots_dir / filename
    cv2.imwrite(str(out_path), snap, [int(cv2.IMWRITE_JPEG_QUALITY), 92])
    return out_path


class PPEDetectorPipeline:
    """Dual-model pipeline: COCO person tracker (ByteTrack) + fine-tuned PPE detector."""

    def __init__(
        self,
        ppe_model_path: str | Path,
        person_model_path: str | Path = "yolo11n.pt",
        imgsz: int = 640,
        person_conf: float = 0.35,
        ppe_conf: float = 0.35,
        iou: float = 0.45,
        device: Optional[str] = None,
        tracker: str = "bytetrack.yaml",
        confirm_seconds: float = 3.0,
        cooldown_seconds: float = 300.0,
        grace_seconds: float = 0.6,
        required_items: Sequence[str] = PPE_ITEMS,
        camera_name: str = "Video Test",
        zone: str = "",
        min_person_height_px: float = 48.0,
    ) -> None:
        self.ppe_model_path = str(ppe_model_path)
        self.person_model_path = str(person_model_path)
        self.imgsz = int(imgsz)
        self.person_conf = float(person_conf)
        self.ppe_conf = float(ppe_conf)
        self.iou = float(iou)
        self.device = device
        self.tracker = tracker
        self.required_items = tuple(required_items)
        self.camera_name = camera_name
        self.zone = zone
        self.min_person_height_px = float(min_person_height_px)

        self.person_model = YOLO(self.person_model_path)
        self.ppe_model = YOLO(self.ppe_model_path, task="detect")
        self.rule_engine = ViolationRuleEngine(
            confirm_seconds=confirm_seconds,
            cooldown_seconds=cooldown_seconds,
            grace_seconds=grace_seconds,
            required_items=self.required_items,
            camera_name=camera_name,
            zone=zone,
        )

    def _extract_persons(self, result: Any) -> List[TrackedPerson]:
        persons: List[TrackedPerson] = []
        boxes = getattr(result, "boxes", None)
        if boxes is None or len(boxes) == 0:
            return persons
        xyxy = boxes.xyxy.cpu().numpy()
        confs = boxes.conf.cpu().numpy()
        ids = boxes.id.int().cpu().numpy() if boxes.id is not None else None
        for i in range(len(xyxy)):
            tid = int(ids[i]) if ids is not None else -(i + 1)
            persons.append(
                TrackedPerson(
                    track_id=tid,
                    box=tuple(float(v) for v in xyxy[i]),
                    conf=float(confs[i]),
                )
            )
        return persons

    def _extract_ppe(self, result: Any) -> List[PPEDetection]:
        dets: List[PPEDetection] = []
        boxes = getattr(result, "boxes", None)
        if boxes is None or len(boxes) == 0:
            return dets
        names = result.names or {i: n for i, n in enumerate(CLASS_NAMES)}
        xyxy = boxes.xyxy.cpu().numpy()
        confs = boxes.conf.cpu().numpy()
        clss = boxes.cls.int().cpu().numpy()
        for i in range(len(xyxy)):
            cls_id = int(clss[i])
            cls_name = names.get(cls_id, CLASS_NAMES[cls_id] if 0 <= cls_id < len(CLASS_NAMES) else str(cls_id))
            dets.append(
                PPEDetection(
                    class_name=cls_name,
                    box=tuple(float(v) for v in xyxy[i]),
                    conf=float(confs[i]),
                )
            )
        return dets

    def process_frame(
        self,
        frame: np.ndarray,
        frame_index: int,
        timestamp_sec: float,
    ) -> Tuple[List[WorkerAssessment], List[PPEDetection], List[ViolationEvent], float]:
        """Run detection, tracking, body-part matching, and temporal rules on one frame."""
        t0 = time.perf_counter()
        track_kwargs: Dict[str, Any] = dict(
            source=frame,
            imgsz=self.imgsz,
            conf=self.person_conf,
            iou=self.iou,
            classes=[0],  # COCO person
            persist=True,
            tracker=self.tracker,
            verbose=False,
        )
        ppe_kwargs: Dict[str, Any] = dict(
            source=frame,
            imgsz=self.imgsz,
            conf=self.ppe_conf,
            iou=self.iou,
            verbose=False,
        )
        if self.device is not None:
            track_kwargs["device"] = self.device
            ppe_kwargs["device"] = self.device

        person_res = self.person_model.track(**track_kwargs)[0]
        ppe_res = self.ppe_model.predict(**ppe_kwargs)[0]

        persons = self._extract_persons(person_res)
        ppe_dets = self._extract_ppe(ppe_res)
        h, w = frame.shape[:2]
        assessments = assess_workers(
            persons=persons,
            detections=ppe_dets,
            frame_size=(w, h),
            conf_threshold=self.ppe_conf,
            min_person_height_px=self.min_person_height_px,
        )
        events = self.rule_engine.update(
            assessments=assessments,
            timestamp_sec=timestamp_sec,
            frame_index=frame_index,
        )
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        return assessments, ppe_dets, events, elapsed_ms


def process_video(
    source: str | Path,
    ppe_model_path: str | Path,
    output_dir: str | Path = "runs/phase4_video_test",
    person_model_path: str | Path = "yolo11n.pt",
    imgsz: int = 640,
    person_conf: float = 0.35,
    ppe_conf: float = 0.35,
    iou: float = 0.45,
    device: Optional[str] = None,
    frame_skip: int = 1,
    max_frames: Optional[int] = None,
    confirm_seconds: float = 3.0,
    cooldown_seconds: float = 300.0,
    required_items: Sequence[str] = PPE_ITEMS,
    camera_name: str = "Video Test",
    zone: str = "Sample Video",
    save_video: bool = True,
    show: bool = False,
) -> Dict[str, Any]:
    """Process a recorded video file and save annotated video, snapshots, and summary."""
    source_path = Path(source)
    if not source_path.exists():
        raise FileNotFoundError(f"Video source not found: {source_path}")

    out_dir = Path(output_dir)
    snapshots_dir = out_dir / "violations"
    out_dir.mkdir(parents=True, exist_ok=True)

    cap = cv2.VideoCapture(str(source_path))
    if not cap.isOpened():
        raise RuntimeError(f"Could not open video source: {source_path}")

    src_fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
    if src_fps <= 0 or np.isnan(src_fps):
        src_fps = 25.0
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    total_src_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or 0
    frame_skip = max(1, int(frame_skip))

    writer = None
    output_video_path: Optional[Path] = None
    if save_video:
        output_video_path = out_dir / f"{source_path.stem}_annotated.mp4"
        fourcc = cv2.VideoWriter_fourcc(*"mp4v")
        writer = cv2.VideoWriter(str(output_video_path), fourcc, src_fps / frame_skip, (width, height))

    pipeline = PPEDetectorPipeline(
        ppe_model_path=ppe_model_path,
        person_model_path=person_model_path,
        imgsz=imgsz,
        person_conf=person_conf,
        ppe_conf=ppe_conf,
        iou=iou,
        device=device,
        confirm_seconds=confirm_seconds,
        cooldown_seconds=cooldown_seconds,
        required_items=required_items,
        camera_name=camera_name,
        zone=zone,
    )

    class_counts: Counter[str] = Counter()
    class_conf_sums: Dict[str, float] = defaultdict(float)
    item_status_counts: Dict[str, Counter[str]] = {item: Counter() for item in PPE_ITEMS}
    inference_ms_list: List[float] = []
    confirmed_records: List[Dict[str, Any]] = []
    unique_worker_ids = set()

    frame_idx = 0
    processed_frames = 0
    wall_start = time.perf_counter()

    try:
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            if frame_idx % frame_skip != 0:
                frame_idx += 1
                continue

            timestamp_sec = frame_idx / src_fps
            assessments, ppe_dets, events, elapsed_ms = pipeline.process_frame(
                frame=frame,
                frame_index=frame_idx,
                timestamp_sec=timestamp_sec,
            )
            inference_ms_list.append(elapsed_ms)
            inst_fps = 1000.0 / max(elapsed_ms, 1e-3)

            for det in ppe_dets:
                class_counts[det.class_name] += 1
                class_conf_sums[det.class_name] += det.conf

            for worker in assessments:
                if worker.track_id >= 0:
                    unique_worker_ids.add(worker.track_id)
                for item in PPE_ITEMS:
                    st = worker.items[item].status
                    item_status_counts[item][st] += 1

            annotated = annotate_frame(
                frame=frame,
                assessments=assessments,
                ppe_detections=ppe_dets,
                required_items=required_items,
                fps=inst_fps,
                frame_index=frame_idx,
                confirmed_count=len(confirmed_records) + len(events),
                active_streaks=pipeline.rule_engine.active_missing_durations(timestamp_sec),
                camera_name=camera_name,
                zone=zone,
            )

            for event in events:
                snap_path = save_violation_snapshot(annotated, event, snapshots_dir)
                rec = asdict(event)
                rec["snapshot_path"] = str(snap_path)
                confirmed_records.append(rec)

            if writer is not None:
                writer.write(annotated)

            if show:
                cv2.imshow(f"Foundry PPE Phase 4 - {camera_name}", annotated)
                if cv2.waitKey(1) & 0xFF == ord("q"):
                    break

            processed_frames += 1
            frame_idx += 1
            if max_frames is not None and processed_frames >= max_frames:
                break
    finally:
        cap.release()
        if writer is not None:
            writer.release()
        if show:
            cv2.destroyAllWindows()

    total_wall_sec = max(1e-6, time.perf_counter() - wall_start)
    avg_inf_ms = float(np.mean(inference_ms_list)) if inference_ms_list else 0.0
    p95_inf_ms = float(np.percentile(inference_ms_list, 95)) if inference_ms_list else 0.0
    effective_fps = processed_frames / total_wall_sec
    avg_model_fps = (1000.0 / avg_inf_ms) if avg_inf_ms > 0 else 0.0

    summary: Dict[str, Any] = {
        "source_video": str(source_path),
        "ppe_model": str(ppe_model_path),
        "person_model": str(person_model_path),
        "output_video": str(output_video_path) if output_video_path else None,
        "settings": {
            "imgsz": imgsz,
            "person_conf": person_conf,
            "ppe_conf": ppe_conf,
            "iou": iou,
            "frame_skip": frame_skip,
            "confirm_seconds": confirm_seconds,
            "cooldown_seconds": cooldown_seconds,
            "required_items": list(required_items),
        },
        "video_info": {
            "width": width,
            "height": height,
            "source_fps": round(src_fps, 2),
            "total_source_frames": total_src_frames,
            "processed_frames": processed_frames,
            "video_duration_tested_sec": round((frame_idx / src_fps), 2),
        },
        "performance": {
            "avg_inference_ms": round(avg_inf_ms, 2),
            "p95_inference_ms": round(p95_inf_ms, 2),
            "avg_model_fps": round(avg_model_fps, 2),
            "end_to_end_fps": round(effective_fps, 2),
            "wall_time_sec": round(total_wall_sec, 2),
        },
        "unique_tracked_workers": len(unique_worker_ids),
        "class_detections": {
            cname: {
                "count": int(class_counts[cname]),
                "mean_conf": round(class_conf_sums[cname] / class_counts[cname], 4)
                if class_counts[cname] > 0
                else 0.0,
            }
            for cname in CLASS_NAMES
        },
        "worker_item_states": {
            item: {
                "present": int(item_status_counts[item]["present"]),
                "missing": int(item_status_counts[item]["missing"]),
                "unknown": int(item_status_counts[item]["unknown"]),
            }
            for item in PPE_ITEMS
        },
        "confirmed_violations_count": len(confirmed_records),
        "violations_file": str(out_dir / "violations.json"),
    }

    (out_dir / "violations.json").write_text(
        json.dumps(confirmed_records, indent=2), encoding="utf-8"
    )
    (out_dir / "summary.json").write_text(
        json.dumps(summary, indent=2), encoding="utf-8"
    )
    return summary


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Phase 4 Foundry PPE Video Testing Pipeline"
    )
    parser.add_argument("--source", required=True, help="Path to input video file")
    parser.add_argument("--ppe-model", required=True, help="Path to fine-tuned best_ppe.pt or best_ppe.onnx")
    parser.add_argument("--person-model", default="yolo11n.pt", help="COCO pretrained person model")
    parser.add_argument("--output-dir", default="runs/phase4_video_test", help="Directory for outputs")
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--person-conf", type=float, default=0.35)
    parser.add_argument("--ppe-conf", type=float, default=0.35)
    parser.add_argument("--iou", type=float, default=0.45)
    parser.add_argument("--device", default=None, help="e.g. 'cpu', '0', or omit for auto")
    parser.add_argument("--frame-skip", type=int, default=1, help="Process every Nth frame")
    parser.add_argument("--max-frames", type=int, default=None, help="Optional cap on processed frames")
    parser.add_argument("--confirm-seconds", type=float, default=3.0)
    parser.add_argument("--cooldown-seconds", type=float, default=300.0)
    parser.add_argument("--camera-name", default="Video Test")
    parser.add_argument("--zone", default="Sample Video")
    parser.add_argument("--no-save-video", action="store_true")
    parser.add_argument("--show", action="store_true", help="Display live OpenCV window (press q to quit)")
    return parser


def main(argv: Optional[Sequence[str]] = None) -> int:
    args = build_arg_parser().parse_args(argv)
    summary = process_video(
        source=args.source,
        ppe_model_path=args.ppe_model,
        output_dir=args.output_dir,
        person_model_path=args.person_model,
        imgsz=args.imgsz,
        person_conf=args.person_conf,
        ppe_conf=args.ppe_conf,
        iou=args.iou,
        device=args.device,
        frame_skip=args.frame_skip,
        max_frames=args.max_frames,
        confirm_seconds=args.confirm_seconds,
        cooldown_seconds=args.cooldown_seconds,
        camera_name=args.camera_name,
        zone=args.zone,
        save_video=not args.no_save_video,
        show=args.show,
    )
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
