from flask import Flask, render_template, request, jsonify
from flask_cors import CORS  # Added CORS import
import sqlite3               # Changed from mysql.connector to sqlite3
import os
from datetime import datetime
from ocr_utils import extract_ticket_data

app = Flask(__name__)
CORS(app)                    # Enabled CORS so frontend can communicate

UPLOAD_FOLDER = "uploads"
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

# Updated DB connection for SQLite3
def get_db():
    conn = sqlite3.connect('../database/railway_updatede.db')
    conn.row_factory = sqlite3.Row             # Allows accessing columns by name like a dictionary
    return conn

@app.route("/")
def home():
    return render_template("index.html")

# LIVE SCAN + VERIFY
@app.route("/scan-and-verify", methods=["POST"])
def scan_and_verify():
    # Added a safety check to make sure an image was actually sent
    if "image" not in request.files:
        return jsonify({"status": "invalid", "message": "No image file uploaded"}), 400

    file = request.files["image"]
    if file.filename == '':
        return jsonify({"status": "invalid", "message": "No selected file"}), 400

    path = os.path.join(UPLOAD_FOLDER, file.filename)
    file.save(path)

    # OCR extract
    data = extract_ticket_data(path)

    if not data["ticket_id"]:
        return jsonify({"status": "invalid", "message": "Could not read ticket"})

    # DB verify
    conn = get_db()
    cursor = conn.cursor()

    # Changed %s to ? (SQLite syntax for parameterized queries)
    cursor.execute(
        "SELECT * FROM passengers WHERE ticket_id = ?",
        (data["ticket_id"],)
    )
    ticket = cursor.fetchone()
    conn.close() # Always close the connection when done!

    if not ticket:
        return jsonify({"status": "invalid", "message": "Fake Ticket (ID not found)"})

    # SQLite stores dates as strings, so we must convert it back to a datetime object to compare
    try:
        # Assuming you save dates in DB as "YYYY-MM-DD HH:MM:SS"
        expiry_time = datetime.strptime(ticket["expiry_date"], "%Y-%m-%d %H:%M:%S")
        if datetime.now() > expiry_time:
            return jsonify({"status": "invalid", "message": "Ticket expired"})
    except ValueError:
        return jsonify({"status": "error", "message": "Database date format error"})

    if (data["source"] and
        (ticket["source"].lower() != data["source"].lower() or
         ticket["destination"].lower() != data["destn"].lower())):
        return jsonify({"status": "invalid", "message": "Route mismatch"})

    return jsonify({
        "status": "valid",
        "message": "✅ Genuine Ticket",
        "extracted": data
    })

if __name__ == "__main__":
    app.run(debug=True, port=5000)