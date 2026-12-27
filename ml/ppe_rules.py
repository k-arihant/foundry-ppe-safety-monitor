"""Body-part PPE matching, unknown-safe state logic, and temporal violation rules.

Follows the project workflow specification:
1. Link each detected PPE item (or missing-PPE class) to a tracked worker by body part.
2. Mark unclear, occluded, or out-of-frame items as ``unknown``, never ``missing``.
3. Confirm a violation only after an item stays ``missing`` for ``confirm_seconds``.
4. Enforce a per-worker, per-item cooldown to prevent duplicate alerts.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Dict, Iterable, List, Optional, Sequence, Tuple

Box = Tuple[float, float, float, float]  # (x1, y1, x2, y2)

CLASS_NAMES: Tuple[str, ...] = (
    "helmet",
    "no_helmet",
    "goggles",
    "no_goggles",
    "gloves",
    "no_gloves",
    "safety_shoes",
    "no_safety_shoes",
    "jacket",
    "no_jacket",
)

PPE_ITEMS: Tuple[str, ...] = (
    "helmet",
    "goggles",
    "gloves",
    "safety_shoes",
    "jacket",
)

POSITIVE_TO_ITEM: Dict[str, str] = {item: item for item in PPE_ITEMS}
NEGATIVE_TO_ITEM: Dict[str, str] = {f"no_{item}": item for item in PPE_ITEMS}

ITEM_LABELS: Dict[str, str] = {
    "helmet": "Safety helmet",
    "goggles": "Safety goggles",
    "gloves": "Safety gloves",
    "safety_shoes": "Safety shoes",
    "jacket": "Safety jacket",
}

# Normalized (x_pad_frac, y_start_frac, y_end_frac) relative to the person bbox.
# Slightly generous margins absorb slight detector jitter and extended arms/feet.
BODY_REGION_CONFIG: Dict[str, Tuple[float, float, float]] = {
    "helmet": (0.10, -0.08, 0.28),
    "goggles": (0.05, 0.04, 0.28),
    "jacket": (0.08, 0.14, 0.64),
    "gloves": (0.20, 0.26, 0.78),
    "safety_shoes": (0.12, 0.70, 1.06),
}

# If the person bbox extends close to the frame border where a body part normally
# lives, treat that item as occluded/out-of-frame rather than missing.
EDGE_MARGIN_PX = 6.0


@dataclass(frozen=True)
class BodyRegion:
    item: str
    box: Box
    visible_in_frame: bool = True


@dataclass(frozen=True)
class TrackedPerson:
    track_id: int
    box: Box
    conf: float


@dataclass(frozen=True)
class PPEDetection:
    class_name: str
    box: Box
    conf: float

    @property
    def item(self) -> Optional[str]:
        if self.class_name in POSITIVE_TO_ITEM:
            return POSITIVE_TO_ITEM[self.class_name]
        return NEGATIVE_TO_ITEM.get(self.class_name)

    @property
    def is_negative(self) -> bool:
        return self.class_name in NEGATIVE_TO_ITEM


@dataclass
class ItemAssessment:
    item: str
    status: str  # "present" | "missing" | "unknown"
    conf: float = 0.0
    matched_detection: Optional[PPEDetection] = None
    reason: str = ""


@dataclass
class WorkerAssessment:
    track_id: int
    box: Box
    conf: float
    items: Dict[str, ItemAssessment] = field(default_factory=dict)

    def missing_items(self, required_items: Iterable[str] = PPE_ITEMS) -> List[str]:
        return [
            item
            for item in required_items
            if item in self.items and self.items[item].status == "missing"
        ]

    def unknown_items(self, required_items: Iterable[str] = PPE_ITEMS) -> List[str]:
        return [
            item
            for item in required_items
            if item in self.items and self.items[item].status == "unknown"
        ]

    def overall_status(self, required_items: Iterable[str] = PPE_ITEMS) -> str:
        req = list(required_items)
        if self.missing_items(req):
            return "missing"
        if self.unknown_items(req):
            return "unknown"
        return "ok"


@dataclass(frozen=True)
class ViolationEvent:
    track_id: int
    item: str
    timestamp_sec: float
    frame_index: int
    confidence: float
    duration_sec: float
    worker_box: Box
    item_box: Optional[Box]
    camera_name: str = ""
    zone: str = ""


def _clip_box(box: Box, frame_w: int, frame_h: int) -> Box:
    x1, y1, x2, y2 = box
    return (
        max(0.0, min(float(frame_w), x1)),
        max(0.0, min(float(frame_h), y1)),
        max(0.0, min(float(frame_w), x2)),
        max(0.0, min(float(frame_h), y2)),
    )


def _box_center(box: Box) -> Tuple[float, float]:
    return ((box[0] + box[2]) * 0.5, (box[1] + box[3]) * 0.5)


def _box_area(box: Box) -> float:
    return max(0.0, box[2] - box[0]) * max(0.0, box[3] - box[1])


def _intersection_area(a: Box, b: Box) -> float:
    ix1 = max(a[0], b[0])
    iy1 = max(a[1], b[1])
    ix2 = min(a[2], b[2])
    iy2 = min(a[3], b[3])
    return max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)


def _ioa(inner: Box, region: Box) -> float:
    area = _box_area(inner)
    if area <= 0.0:
        return 0.0
    return _intersection_area(inner, region) / area


def _point_in_box(pt: Tuple[float, float], box: Box) -> bool:
    return box[0] <= pt[0] <= box[2] and box[1] <= pt[1] <= box[3]


def _normalized_center_dist(det_box: Box, region_box: Box) -> float:
    dx = _box_center(det_box)[0] - _box_center(region_box)[0]
    dy = _box_center(det_box)[1] - _box_center(region_box)[1]
    rw = max(1.0, region_box[2] - region_box[0])
    rh = max(1.0, region_box[3] - region_box[1])
    return ((dx / rw) ** 2 + (dy / rh) ** 2) ** 0.5


def get_body_region(
    person_box: Box,
    item: str,
    frame_size: Optional[Tuple[int, int]] = None,
) -> BodyRegion:
    """Compute the expected body-part box for ``item`` within a person bbox."""
    x_pad_frac, y_start_frac, y_end_frac = BODY_REGION_CONFIG[item]
    x1, y1, x2, y2 = person_box
    pw = max(1.0, x2 - x1)
    ph = max(1.0, y2 - y1)

    rx1 = x1 - pw * x_pad_frac
    rx2 = x2 + pw * x_pad_frac
    ry1 = y1 + ph * y_start_frac
    ry2 = y1 + ph * y_end_frac
    raw_region = (rx1, ry1, rx2, ry2)

    visible = True
    if frame_size is not None:
        fw, fh = frame_size
        if item in ("helmet", "goggles") and y1 <= EDGE_MARGIN_PX:
            visible = False
        elif item == "safety_shoes" and y2 >= fh - EDGE_MARGIN_PX:
            visible = False
        elif item in ("jacket", "gloves") and (x1 <= EDGE_MARGIN_PX or x2 >= fw - EDGE_MARGIN_PX):
            # Side-cropped upper body can hide hands/torso.
            if item == "gloves":
                visible = False
        clipped = _clip_box(raw_region, fw, fh)
        if _box_area(clipped) <= 0.0:
            visible = False
        return BodyRegion(item=item, box=clipped, visible_in_frame=visible)

    return BodyRegion(item=item, box=raw_region, visible_in_frame=visible)


def assess_workers(
    persons: Sequence[TrackedPerson],
    detections: Sequence[PPEDetection],
    frame_size: Optional[Tuple[int, int]] = None,
    conf_threshold: float = 0.35,
    min_ioa: float = 0.25,
    min_person_height_px: float = 48.0,
) -> List[WorkerAssessment]:
    """Match PPE detections to tracked workers by body region.

    Any item without a clear, confident positive or negative detection (or on a
    too-small / cropped worker) is reported as ``unknown`` rather than ``missing``.
    """
    assessments: List[WorkerAssessment] = [
        WorkerAssessment(track_id=p.track_id, box=p.box, conf=p.conf)
        for p in persons
    ]
    if not persons:
        return assessments

    regions: List[Dict[str, BodyRegion]] = [
        {item: get_body_region(p.box, item, frame_size) for item in PPE_ITEMS}
        for p in persons
    ]

    # Collect candidate matches per (worker_idx, item).
    matched: List[Dict[str, Dict[str, List[PPEDetection]]]] = [
        {item: {"pos": [], "neg": []} for item in PPE_ITEMS}
        for _ in persons
    ]

    for det in detections:
        if det.conf < conf_threshold:
            continue
        item = det.item
        if item is None:
            continue
        center = _box_center(det.box)

        best_idx: Optional[int] = None
        best_score = float("-inf")
        for idx in range(len(persons)):
            region = regions[idx][item]
            ioa = _ioa(det.box, region.box)
            in_region = _point_in_box(center, region.box)
            if not in_region and ioa < min_ioa:
                continue
            dist = _normalized_center_dist(det.box, region.box)
            # Favor high overlap inside the region, break ties by center closeness.
            score = ioa * 2.0 + (0.5 if in_region else 0.0) - dist
            if score > best_score:
                best_score = score
                best_idx = idx

        if best_idx is not None:
            bucket = "neg" if det.is_negative else "pos"
            matched[best_idx][item][bucket].append(det)

    for idx, person in enumerate(persons):
        person_h = max(0.0, person.box[3] - person.box[1])
        too_small = person_h < min_person_height_px

        for item in PPE_ITEMS:
            region = regions[idx][item]
            pos_list = matched[idx][item]["pos"]
            neg_list = matched[idx][item]["neg"]
            best_pos = max(pos_list, key=lambda d: d.conf) if pos_list else None
            best_neg = max(neg_list, key=lambda d: d.conf) if neg_list else None

            if best_pos and best_neg:
                if best_pos.conf >= best_neg.conf:
                    assessments[idx].items[item] = ItemAssessment(
                        item=item,
                        status="present",
                        conf=best_pos.conf,
                        matched_detection=best_pos,
                        reason="positive_higher_conf",
                    )
                else:
                    assessments[idx].items[item] = ItemAssessment(
                        item=item,
                        status="missing",
                        conf=best_neg.conf,
                        matched_detection=best_neg,
                        reason="negative_higher_conf",
                    )
            elif best_pos:
                assessments[idx].items[item] = ItemAssessment(
                    item=item,
                    status="present",
                    conf=best_pos.conf,
                    matched_detection=best_pos,
                    reason="positive_detected",
                )
            elif best_neg:
                if too_small:
                    assessments[idx].items[item] = ItemAssessment(
                        item=item,
                        status="unknown",
                        conf=best_neg.conf,
                        matched_detection=best_neg,
                        reason="worker_too_small",
                    )
                else:
                    assessments[idx].items[item] = ItemAssessment(
                        item=item,
                        status="missing",
                        conf=best_neg.conf,
                        matched_detection=best_neg,
                        reason="negative_detected",
                    )
            else:
                reason = "out_of_frame_or_occluded" if not region.visible_in_frame else "no_clear_detection"
                if too_small:
                    reason = "worker_too_small"
                assessments[idx].items[item] = ItemAssessment(
                    item=item,
                    status="unknown",
                    conf=0.0,
                    matched_detection=None,
                    reason=reason,
                )

    return assessments


@dataclass
class _MissingStreak:
    first_seen_sec: float
    last_seen_sec: float
    max_conf: float
    last_conf: float
    last_worker_box: Box
    last_item_box: Optional[Box]


class ViolationRuleEngine:
    """Stateful temporal persistence + cooldown tracker per (worker, PPE item)."""

    def __init__(
        self,
        confirm_seconds: float = 3.0,
        cooldown_seconds: float = 300.0,
        grace_seconds: float = 0.6,
        required_items: Sequence[str] = PPE_ITEMS,
        camera_name: str = "",
        zone: str = "",
    ) -> None:
        self.confirm_seconds = float(confirm_seconds)
        self.cooldown_seconds = float(cooldown_seconds)
        self.grace_seconds = float(grace_seconds)
        self.required_items = tuple(required_items)
        self.camera_name = camera_name
        self.zone = zone

        self._streaks: Dict[Tuple[int, str], _MissingStreak] = {}
        self._last_alert_sec: Dict[Tuple[int, str], float] = {}

    def update(
        self,
        assessments: Sequence[WorkerAssessment],
        timestamp_sec: float,
        frame_index: int,
    ) -> List[ViolationEvent]:
        """Advance rule state with the current frame and return newly confirmed violations."""
        events: List[ViolationEvent] = []
        seen_missing_keys = set()

        for worker in assessments:
            for item in self.required_items:
                item_state = worker.items.get(item)
                if item_state is None:
                    continue
                key = (worker.track_id, item)

                if item_state.status == "missing":
                    seen_missing_keys.add(key)
                    item_box = (
                        item_state.matched_detection.box
                        if item_state.matched_detection is not None
                        else None
                    )
                    streak = self._streaks.get(key)
                    if streak is None:
                        streak = _MissingStreak(
                            first_seen_sec=timestamp_sec,
                            last_seen_sec=timestamp_sec,
                            max_conf=item_state.conf,
                            last_conf=item_state.conf,
                            last_worker_box=worker.box,
                            last_item_box=item_box,
                        )
                        self._streaks[key] = streak
                    else:
                        streak.last_seen_sec = timestamp_sec
                        streak.max_conf = max(streak.max_conf, item_state.conf)
                        streak.last_conf = item_state.conf
                        streak.last_worker_box = worker.box
                        streak.last_item_box = item_box

                    duration = timestamp_sec - streak.first_seen_sec
                    last_alert = self._last_alert_sec.get(key)
                    cooldown_ok = (
                        last_alert is None
                        or (timestamp_sec - last_alert) >= self.cooldown_seconds
                    )
                    if duration >= self.confirm_seconds and cooldown_ok:
                        self._last_alert_sec[key] = timestamp_sec
                        events.append(
                            ViolationEvent(
                                track_id=worker.track_id,
                                item=item,
                                timestamp_sec=timestamp_sec,
                                frame_index=frame_index,
                                confidence=round(streak.max_conf, 4),
                                duration_sec=round(duration, 2),
                                worker_box=worker.box,
                                item_box=item_box,
                                camera_name=self.camera_name,
                                zone=self.zone,
                            )
                        )
                elif item_state.status == "present":
                    # Clear confirmation immediately when item is clearly worn again.
                    self._streaks.pop(key, None)

        # Drop stale missing streaks that disappeared longer than grace_seconds
        # (including prolonged "unknown" or worker leaving the frame).
        stale_keys = [
            key
            for key, streak in self._streaks.items()
            if key not in seen_missing_keys
            and (timestamp_sec - streak.last_seen_sec) > self.grace_seconds
        ]
        for key in stale_keys:
            self._streaks.pop(key, None)

        return events

    def reset(self) -> None:
        self._streaks.clear()
        self._last_alert_sec.clear()

    def active_missing_durations(self, timestamp_sec: float) -> Dict[Tuple[int, str], float]:
        return {
            key: round(max(0.0, timestamp_sec - streak.first_seen_sec), 2)
            for key, streak in self._streaks.items()
        }
