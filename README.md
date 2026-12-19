

Plan → run → check → forecast, using a local LLM (Ollama) via an OpenAI-compatible API.

## Prereqs
- Python 3.11+, Node 20+
- Ollama running with a model: `ollama pull llama3.1:8b && ollama serve`

## Backend
```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn pm_agent.api:app --reload --port 8000

## Task board, comments, export, workload
- **Tasks** on a project page: List / Board (drag between columns), filter by milestone or assignee, sort by priority or due date. Open a task for priority, due date, status and comments.
- **Comments** support @mentions (team members only); mentions show on the Dashboard and in team activity.
- **Export**: Settings -> Export all data, or Export on a project. JSON (optionally with files) or CSV (tasks / comments).
- **Workload** page: open days per teammate vs a capacity you set (default 10 days), with over-capacity alerts.
- Backend: `backend/pm_agent/taskboard.py`. New tables (`taskmeta`, `taskcomment`) are created automatically on startup.
