export interface Task {
  id: string;
  title: string;
  description: string;
  status: 'todo' | 'inprogress' | 'completed';
  assignee?: string;
  priority: 'low' | 'medium' | 'high';
  createdAt: string;
}

export type BoardData = {
  [key in Task['status']]: Task[];
};
