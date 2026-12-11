import traceback
from dotenv import load_dotenv

load_dotenv(override=True)

from app.storage import storage
from app.llm import ask_llm

run_id = "run_795f5750a200"
run = storage.get_run(run_id)
print("RUN:", run)

try:
    answer = ask_llm(run["prompt"], model=run["model"])
    print("ANSWER:", answer)
except Exception:
    traceback.print_exc()
