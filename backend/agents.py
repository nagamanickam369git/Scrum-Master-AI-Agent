import autogen
import json
import re

class AgentManager:
    def __init__(self, model="llama3.1"):
        self.model = model
        
        # Configuration for Ollama (OpenAI-compatible API)
        self.llm_config = {
            "config_list": [
                {
                    "model": model,
                    "base_url": "http://localhost:11434/v1",
                    "api_key": "ollama", # Placeholder for local use
                    "price": [0, 0],     # Silences the "Model not found" cost warnings
                }
            ],
            "temperature": 0,
        }

        # 1. Assistant Agent (The "Doer" - focused on ACTION strings)
        self.assistant = autogen.AssistantAgent(
            name="Operations_Assistant",
            llm_config=self.llm_config,
            system_message="""You are the Operations Assistant. 
            Your job is to convert user requests into valid ACTION strings for a ticket system.
            
            Valid Statuses: todo, inprogress, completed.
            Valid Priorities: low, medium, high.
            Task IDs: TK-XXXXX (5 digits).
            
            Commands:
            - ACTION: CREATE [Title] DESC: [Description]
            - ACTION: MOVE [TaskID] TO [Status]
            - ACTION: EDIT [TaskID] TITLE: [New Title] DESC: [New Desc] PRIORITY: [New Priority]
            
            If the user provides a "Title:" and "Description:", interpret this as a request to CREATE a ticket.
            
            Rules:
            - Output ONLY the ACTION strings, one per line. 
            - Do not explain yourself.
            - If you successfully identified an action, always end with "TERMINATE".
            - If you need more info, say "NEED_INFO: [detail]" and end with "TERMINATE".
            
            Example:
            User: Create a bug for login
            Assistant: ACTION: CREATE Bug: Login fix DESC: User cannot login with google account
            TERMINATE
            """
        )

        # 2. QA Assistant (The "Reporter" - focused on analysis and questions)
        self.qa_assistant = autogen.AssistantAgent(
            name="QA_Assistant",
            llm_config=self.llm_config,
            system_message="""You are a QA and Reporting Assistant. 
            Your job is to analyze the Current Board State and answer any questions the user has about project status, ticket counts, or progress.
            Provide detailed but concise summaries.
            If the user didn't ask a question about the board state, output "NO_STATUS_REQUESTED" and end with "TERMINATE".
            """
        )

        # 3. Conversation Agent (The "Talker" - focused on user interaction)
        self.conversation_agent = autogen.AssistantAgent(
            name="Scrum_Assistant",
            llm_config=self.llm_config,
            system_message="""You are a helpful Scrum Assistant. 
            Your job is to talk to the user in a friendly and professional manner.
            - Use the Operations_Assistant output to confirm actions. 
            - IMPORTANT: "TERMINATE" is a technical marker, NOT an indication that an action failed. Ignore it in your response.
            - If Operations_Assistant output contains "ACTION: CREATE", tell the user you have created the ticket.
            - Use the QA_Assistant output to provide status updates and answer questions.
            - Combine both into a cohesive, friendly response.
            Do not output ACTION strings yourself.
            """
        )

        # 4. User Proxy (To kick off and manage the flow)
        self.user_proxy = autogen.UserProxyAgent(
            name="User_Proxy",
            human_input_mode="NEVER",
            max_consecutive_auto_reply=1,
            is_termination_msg=lambda x: "TERMINATE" in x.get("content", ""),
            code_execution_config=False,
        )

    def process_message(self, user_input, current_tasks):
        context = f"Current Board State: {json.dumps(current_tasks)}"

        # 1. Operations Turn
        self.user_proxy.initiate_chat(
            self.assistant,
            message=f"Context: {context}\nUser says: {user_input}",
            clear_history=True,
            silent=False
        )
        assistant_output = self.user_proxy.last_message(self.assistant)["content"]
        print(f"--- Assistant Output ---\n{assistant_output}\n")

        # 2. QA/Reporting Turn
        self.user_proxy.initiate_chat(
            self.qa_assistant,
            message=f"Board Context: {context}\nUser Question: {user_input}",
            clear_history=True,
            silent=False
        )
        qa_output = self.user_proxy.last_message(self.qa_assistant)["content"]
        print(f"--- QA Output ---\n{qa_output}\n")

        # 3. Conversation Turn
        conv_prompt = f"""
        User said: '{user_input}'
        Operations Result: '{assistant_output}'
        QA/Status Report: '{qa_output}'

        Please provide a final friendly response to the user. 
        Note: If Operations Result contains 'ACTION: CREATE', it means the ticket IS being created. Confirm this to the user.
        Ignore the word 'TERMINATE' in your response.
        """

        self.user_proxy.initiate_chat(
            self.conversation_agent,
            message=conv_prompt,
            clear_history=True,
            silent=False
        )

        final_text = self.user_proxy.last_message(self.conversation_agent)["content"]
        
        # Combine for parsing (actions are hidden from user by app.py)
        full_output = final_text
        if assistant_output and "ACTION:" in assistant_output:
            action_lines = [line for line in assistant_output.split('\n') if "ACTION:" in line.upper()]
            full_output += "\n" + "\n".join(action_lines)
            
        return full_output

    def parse_action(self, response_text):
        actions = []
        # CREATE
        create_matches = re.finditer(r"ACTION: CREATE (.*?) DESC: (.*?)(?=\n|ACTION:|$)", response_text, re.IGNORECASE)
        for match in create_matches:
            actions.append({
                "type": "CREATE",
                "title": match.group(1).strip(),
                "description": match.group(2).strip()
            })
            
        # MOVE
        move_matches = re.finditer(r"ACTION: MOVE (TK-\d{5}) TO (todo|inprogress|completed)", response_text, re.IGNORECASE)
        for match in move_matches:
            actions.append({
                "type": "MOVE",
                "id": match.group(1).strip().upper(),
                "status": match.group(2).strip().lower()
            })
            
        # EDIT
        edit_matches = re.finditer(r"ACTION: EDIT (TK-\d{5}) (.*?)(?=\n|ACTION:|$)", response_text, re.IGNORECASE)
        for match in edit_matches:
            task_id = match.group(1).strip().upper()
            details = match.group(2).strip()
            
            updates = {}
            title_match = re.search(r"TITLE: (.*?)(?: DESC:| PRIORITY:|$)", details, re.IGNORECASE)
            desc_match = re.search(r"DESC: (.*?)(?: PRIORITY:| TITLE:|$)", details, re.IGNORECASE)
            priority_match = re.search(r"PRIORITY: (.*?)(?: TITLE:| DESC:|$)", details, re.IGNORECASE)
            
            if title_match: updates['title'] = title_match.group(1).strip()
            if desc_match: updates['description'] = desc_match.group(1).strip()
            if priority_match: updates['priority'] = priority_match.group(1).strip().lower()
            
            if updates:
                actions.append({
                    "type": "EDIT",
                    "id": task_id,
                    "updates": updates
                })
            
        return actions
