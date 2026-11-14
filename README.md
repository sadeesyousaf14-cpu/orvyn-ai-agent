
## ORVYN AI - Development Status

ORVYN AI is an AI agent project developed under VisionArc.

### Architecture

- Backend: Python and FastAPI
- Vector Database: Qdrant
- Frontend: HTML, CSS, JavaScript
- Infrastructure: Docker
- AI Providers: MockProvider and GeminiProvider

### API Endpoints

- GET /health - Check API health
- GET /model-status - Check the selected AI provider
- POST /chat - Send messages to the agent

### AI Provider Status

The application currently runs in demo mode.

MockProvider returns simulated responses.

GeminiProvider is implemented but requires
a valid GEMINI_API_KEY.

Live Gemini responses have not been verified yet.

### Testing

Eight automated tests currently pass.

Run tests inside the Docker container:

docker compose exec app python -m unittest discover -s tests -p "test_*.py" -v

### Frontend Development

The ORVYN workspace frontend is available at:

http://127.0.0.1:5500/orvyn.html

Start the local frontend server:

python -m http.server 5500 --bind 127.0.0.1 --directory frontend

### Next Steps

- Complete the frontend design
- Integrate a working AI model
- Expand agent workflows
- Improve reliability and error handling

