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


