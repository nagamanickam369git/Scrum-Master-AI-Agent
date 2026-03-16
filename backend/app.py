import json
import os
import uuid
import re
import random
from datetime import datetime
from flask import Flask, request, jsonify
from flask_socketio import SocketIO, emit
from flask_cors import CORS
from agents import AgentManager

app = Flask(__name__)
CORS(app)
socketio = SocketIO(app, cors_allowed_origins="*")

DB_FILE = 'db.json'
agent_manager = AgentManager()

# --- Database Helpers ---
def load_db():
    if not os.path.exists(DB_FILE):
        return {"tasks": []}
    try:
        with open(DB_FILE, 'r') as f:
            return json.load(f)
    except:
        return {"tasks": []}

def save_db(data):
    with open(DB_FILE, 'w') as f:
        json.dump(data, f, indent=2)

def generate_ticket_id():
    # Generates a unique 5-digit ID like TK-12345
    db = load_db()
    existing_ids = {t.get('id') for t in db['tasks']}
    while True:
        new_id = f"TK-{random.randint(10000, 99999)}"
        if new_id not in existing_ids:
            return new_id

# --- Task Management ---
def add_task(title, description, status='todo', priority='medium'):
    db = load_db()
    new_task = {
        "id": generate_ticket_id(),
        "title": title,
        "description": description,
        "status": status,
        "priority": priority,
        "createdAt": datetime.utcnow().isoformat() + "Z"
    }
    db['tasks'].append(new_task)
    save_db(db)
    socketio.emit('task_updated', db['tasks'])
    return new_task

def update_task_status(task_id, new_status):
    db = load_db()
    updated = False
    for task in db['tasks']:
        if task['id'] == task_id or task.get('id', '').endswith(task_id): # Match full or partial
            task['status'] = new_status
            updated = True
            break
    if updated:
        save_db(db)
        socketio.emit('task_updated', db['tasks'])
    return updated

def edit_task(task_id, updates):
    db = load_db()
    updated = False
    for task in db['tasks']:
        if task['id'] == task_id or task.get('id', '').endswith(task_id):
            for key, value in updates.items():
                if key in ['title', 'description', 'priority', 'status']:
                    task[key] = value
            updated = True
            break
    if updated:
        save_db(db)
        socketio.emit('task_updated', db['tasks'])
    return updated

# --- Routes ---
@app.route('/api/tasks', methods=['GET'])
def get_tasks():
    db = load_db()
    return jsonify(db['tasks'])

@app.route('/api/tasks', methods=['POST'])
def create_task():
    data = request.json
    task = add_task(data['title'], data['description'], data.get('status', 'todo'), data.get('priority', 'medium'))
    return jsonify(task)

@app.route('/api/tasks/<task_id>', methods=['PATCH'])
def patch_task(task_id):
    data = request.json
    if 'status' in data and len(data) == 1:
        update_task_status(task_id, data['status'])
    else:
        edit_task(task_id, data)
    return jsonify({"success": True})

@app.route('/api/chat', methods=['POST'])
def chat():
    user_input = request.json.get('message')
    db = load_db()
    
    try:
        response_text = agent_manager.process_message(user_input, db['tasks'])
        actions = agent_manager.parse_action(response_text)

        actions_performed = False
        for action in actions:
            if action['type'] == 'CREATE':
                add_task(action['title'], action['description'])
                actions_performed = True
            elif action['type'] == 'MOVE':
                if update_task_status(action['id'], action['status']):
                    actions_performed = True
            elif action['type'] == 'EDIT':
                if edit_task(action['id'], action['updates']):
                    actions_performed = True

        # Refresh the board if any changes were made
        if actions_performed:
            updated_db = load_db()
            socketio.emit('task_updated', updated_db['tasks'])

        # Strip ACTION lines for the final clean response
        clean_response = re.sub(r"(?i)^ACTION:.*$", "", response_text, flags=re.MULTILINE).strip()
        
        if not clean_response:
            if response_text.strip():
                # If everything was ACTION lines, use a default confirmation
                if not re.sub(r"(?i)ACTION:.*", "", response_text).strip():
                    clean_response = "Operations completed successfully."
                else:
                    clean_response = response_text
            else:
                clean_response = "Operations completed successfully."

        return jsonify({"response": clean_response})

    except Exception as e:
        print(f"Agent Error: {e}")
        return jsonify({"response": f"Error: {str(e)}"}), 500

@socketio.on('connect')
def handle_connect():
    emit('task_updated', load_db()['tasks'])

if __name__ == '__main__':
    socketio.run(app, host='0.0.0.0', port=7600, debug=True, allow_unsafe_werkzeug=True)
