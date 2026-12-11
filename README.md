# Foundry PPE Safety Monitor

AI-powered worker safety monitoring system for foundry operations. Detects workers and five required personal protective equipment (PPE) items from recorded videos, webcams, and RTSP CCTV streams, stores violation evidence, and serves live alerts and analytics on a React dashboard.

## Required PPE Items
1. **Helmet** (`helmet`)
2. **Safety Goggles** (`goggles`)
3. **Gloves** (`gloves`)
4. **Safety Shoes** (`safety_shoes`)
5. **Jacket** (`jacket`)

## Technology Stack
- **Video Input:** OpenCV (video files, webcam, RTSP streams)
- **Detection & Tracking:** Ultralytics YOLO + ByteTrack
- **Training:** Google Colab
- **Backend & Database:** Python, FastAPI, SQLite
- **Frontend:** React (`Overview`, `Live cameras`, `Violation history`, `Camera setup`)

## Repository Structure
```text
foundry-ppe-safety-monitor/
├── docs/                       # Workflow specification, UI mockup PDFs, dataset shortlist
├── notebooks/                  # Google Colab / Jupyter notebooks (dataset prep, training, video test)
├── ml/                         # Inference, ByteTrack tracking, body-part matching & rule engine
├── backend/                    # FastAPI app, SQLite models, stream workers, violation storage
├── frontend/                   # React dashboard
├── data/                       # (gitignored) Raw & YOLO-formatted datasets
├── weights/                    # (gitignored) Trained YOLO weights (.pt)
├── .gitignore
├── LICENSE
└── README.md
```

## Project Phases
1. **Phase 1 — Find & Choose PPE Datasets** *(In Progress)* — see [docs/dataset_shortlist.md](docs/dataset_shortlist.md)
2. **Phase 2 — Prepare Datasets** — see [notebooks/01_ppe_dataset_exploration_and_prep.ipynb](notebooks/01_ppe_dataset_exploration_and_prep.ipynb)
3. **Phase 3 — Choose Pretrained Model & Fine-Tune**
4. **Phase 4 — Test on Video Files**
5. **Phase 5 — Test with Webcam**
6. **Phase 6 — Build FastAPI Backend & React Dashboard**
7. **Phase 7 — Connect RTSP CCTV Cameras**

## Reference Documents
- [AI Worker Safety Monitoring System Project Workflow](docs/AI%20Worker%20Safety%20Monitoring%20System%20Project%20Workflow.pdf)
- [Foundry Worker Safety Dashboard Mockup](docs/Foundry%20Worker%20Safety%20Dashboard%20(1).pdf)
- Google Colab Workspace: `https://colab.research.google.com/drive/1Kea3TJ-OKJUbHtMZcCnWg7L2fe61VXFy`
