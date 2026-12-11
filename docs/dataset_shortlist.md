# Phase 1: PPE Dataset Shortlist

Target PPE items required for foundry monitoring:
- **Positive classes:** `helmet`, `goggles`, `gloves`, `safety_shoes`, `jacket`
- **Negative / missing-gear classes (where available):** `no_helmet`, `no_goggles`, `no_gloves`, `no_safety_shoes`, `no_jacket`

*(COCO-pretrained YOLO is used separately for `person` detection and ByteTrack tracking as specified in the project workflow.)*

---

## 1. Candidate Image Datasets (Training & Evaluation)

| # | Dataset Name & Link | Platform | Raw Images | Relevant Classes | License | Quality / Prep Notes | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | [ppe-detection-vpw6m](https://universe.roboflow.com/bilal-ea8ly/ppe-detection-vpw6m/dataset/1) | Roboflow | 2,092 *(5,026 in v1/v2)* | `helmet`, `vest`, `human`, `boots`, `gloves` | `CC BY 4.0` | **Fork & export un-augmented:** `v1`/`v2` apply 2.4x noise speckle + `640x640` stretch. | Needs clean fork |
| 2 | [gloves-shoes](http://universe.roboflow.com/siddharth-arora-yjqcj/gloves-shoes) | Roboflow | ~5,900–7,300+ *(check exact version)* | `gloves`, `no_gloves`, `shoes`, `barefeet` | `CC BY 4.0` | Visually verify industrial work gloves & safety boots vs. casual/medical images before merging. | Needs visual check |
| 3 | [helmet-goggles](https://universe.roboflow.com/cyuta/helmet-goggles) | Roboflow | *Verify on Images tab* | `helmet`, `vest`, `goggles`, `no-goggles`, `Person` | `CC BY 4.0` | Check `goggles` / `no-goggles` class balance; deduplicate against dataset #4. | Needs visual check |
| 4 | [ppe-detection-using-cv](https://universe.roboflow.com/ai-camp-safety-equipment-detection/ppe-detection-using-cv) | Roboflow | ~2,050+ *(verify version)* | `helmet`, `no-helmet`, `goggles`, `no-goggles`, `vest`, `no-vest`, `Person` | `CC BY 4.0` *(confirm on version)* | Useful negative classes (`no-helmet`, `no-vest`, `no-goggles`). Deduplicate against dataset #3. | Needs visual check |
| 5 | [SH17 Dataset for PPE Detection](https://github.com/ahmadmughees/SH17dataset) *(also on Kaggle under `mughees`)* | GitHub / Kaggle | 8,099 *(75,994 instances)* | `helmet`, `glasses`, `gloves`, `shoes`, `safety-suit`, `safety-vest`, `person` | `CC BY-NC-SA 4.0` *(Pexels image terms)* | Manufacturing/industrial focus; supplies `safety-suit` (`jacket`) + `shoes` + `gloves` + `glasses`. **Non-commercial license**—confirm project licensing requirements before shipping commercially. | Ready for Phase 2 |
| 6 | [Ultralytics Construction-PPE](https://docs.ultralytics.com/datasets/detect/construction-ppe/) | Ultralytics (`construction-ppe.yaml`) | ~1,012 *(15k+ boxes)* | `helmet`, `gloves`, `vest`, `boots`, `goggles`, `person`, `no_helmet`, `no_gloves`, `no_vest`, `no_boots`, `no_goggles` | `CC BY 4.0` | Auto-downloads via `construction-ppe.zip`; provides clean `no_boots`, `no_gloves`, `no_goggles`, `no_helmet` negative classes. | Ready for Phase 2 |

---

## 2. Candidate Video Datasets (Phase 4 Testing & Phase 7 RTSP Simulation)

| # | Video Source | Environment | Duration / Count | Notes | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | Company Foundry CCTV Clips *(if available)* | Actual plant bays (pouring, furnace, fettling) | TBD | Best source for real glare, sparks, smoke, and camera angles. | Pending mentor |
| 2 | Public Industrial / Metalworking Clips | Pexels / Pixabay (`foundry`, `welding`, `factory worker`) | 3–5 clips | Used for Phase 4 bounding-box & ByteTrack testing if plant footage is unavailable. | Searching |

---

## 3. Unified YOLO Class Mapping (Target for Phase 2)

```yaml
names:
  0: helmet
  1: no_helmet
  2: goggles
  3: no_goggles
  4: gloves
  5: no_gloves
  6: safety_shoes
  7: no_safety_shoes
  8: jacket
  9: no_jacket
```

> **Note:** During Phase 2 remapping, `boots` / `shoes` map to `6: safety_shoes`; `barefeet` maps to `7: no_safety_shoes` (if industrial); confirm whether `vest` / `no-vest` should map to `jacket` / `no_jacket` or be kept separate / supplemented by a jacket dataset.
