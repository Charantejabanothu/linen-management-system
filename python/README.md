# Python Backend And Analytics

This folder is the Python part of the linen management project.

`fastapi_app.py` is the FastAPI backend. It exposes the same `http://localhost:5000/api/...` routes used by the React/Vite frontend apps and connects to the MySQL database using environment variables or local defaults.

Database settings are loaded from the project root `.env`, then `python/.env`, then the old Node backend `.env` path if it exists. Use `.env.example` as the template.

`app.py` is the older Python `http.server` backend kept for reference/fallback.

`linen_analytics.py` is the Python analytics/reporting utility. It reads `http://localhost:5000/api/operations`, calculates inventory, dirty ratio, laundry batch, and staff KPIs, then writes a JSON report.

Install the FastAPI dependencies from the project root:

```bash
python -m pip install -r python/requirements.txt
```

Run the FastAPI backend from the project root:

```bash
npm run api:fastapi
```

Run it from the project root:

```bash
npm run analytics:python
```

If the API is not running, test the Python module with demo data:

```bash
npm run analytics:python -- --demo
```

Interview answer:

> The frontend is React with Vite. The backend is implemented in Python and exposes REST APIs for authentication, linen requests, complaints, feedback, and admin state. Python is also used for analytics/report generation from the live operations API.
