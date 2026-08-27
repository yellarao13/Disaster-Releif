# DisasterRelief — Disaster Relief Allocation System

This version keeps the existing project structure while adding the requested operational workflow.

## Workflow
1. Field Worker submits a GPS-verified problem.
2. The server calculates an explainable priority score and classifies it as **CRITICAL / HIGH / MEDIUM / LOW**.
3. The problem starts as **PENDING** and appears on the Coordinator dashboard.
4. Coordinator chooses **Approve** or **Reject**. Rejection requires a reason.
5. Approval checks Food, Water and Medical stock.
6. If stock is insufficient, the problem is **ESCALATED** to another active coordinator. If it is already reassigned, that coordinator keeps ownership until stock is added.
7. When approved and resources are sufficient, the coordinator can **Distribute & Complete**.
8. Resource quantities are consumed from stock using FIFO order.
9. Completed and rejected records are moved to **Completed Problems** and are locked.
10. Pending problems remain on the main Coordinator dashboard.
11. Resource **Edit** and **Delete** actions are backed by working API endpoints.

## Priority / ML note
The current priority engine is intentionally **not ML**. It is an explainable weighted scoring system using affected population, food need, water need, medical need and emergency type. No fake ML model is claimed.

For a real ML model, collect a labelled historical dataset containing the same features plus the final human-assigned priority/severity. A model can then be trained and compared against the current rule-based baseline.

## Clean-start data
Run this once to remove all users and operational data while leaving the administrator configuration untouched:

```bash
cd backend
python3 reset_data.py
```

The current development database has been reset and contains zero users, reports, resources, messages, notifications, audit records and sessions.

## Backend
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export RELIEFOPS_ADMIN_USERNAME=yellarao
export RELIEFOPS_ADMIN_PASSWORD='YOUR_EXISTING_ADMIN_PASSWORD'
export DISASTERRELIEF_DEV_SHOW_OTP=true
uvicorn main:app --reload --port 8000 --no-access-log
```

## Frontend
```bash
cd frontend
npm install
npm run dev
```

The frontend uses `VITE_API_URL=http://localhost:8000` by default.
