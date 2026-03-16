import React from 'react';
import { Droppable } from '@hello-pangea/dnd';
import { Task } from '../types';
import TaskCard from './TaskCard';
import { Plus, MoreHorizontal } from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface ColumnProps {
  id: string;
  title: string;
  tasks: Task[];
  onAddTask: (status: Task['status']) => void;
}

const Column: React.FC<ColumnProps> = ({ id, title, tasks, onAddTask }) => {
  return (
    <div className="flex flex-col w-80 h-full max-h-[calc(100vh-140px)] bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden">
      <div className="flex items-center justify-between p-4 bg-slate-50 border-b border-slate-300">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-bold text-slate-700 capitalize tracking-wide">{title.replace(/([A-Z])/g, ' $1').trim()}</h3>
          <span className="px-2 py-0.5 text-[10px] font-bold bg-slate-200 text-slate-600 rounded-full border border-slate-300">
            {tasks.length}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button 
            onClick={() => onAddTask(id as Task['status'])}
            className="p-1 hover:bg-slate-200 rounded-md text-slate-400 hover:text-blue-600 transition-all duration-200"
          >
            <Plus size={16} />
          </button>
          <button className="p-1 hover:bg-slate-200 rounded-md text-slate-400 hover:text-slate-600 transition-all duration-200">
            <MoreHorizontal size={16} />
          </button>
        </div>
      </div>
      
      <Droppable droppableId={id}>
        {(provided, snapshot) => (
          <div
            {...provided.droppableProps}
            ref={provided.innerRef}
            className={cn(
              'flex-1 p-3 overflow-y-auto transition-colors duration-200 bg-slate-50/30',
              snapshot.isDraggingOver ? 'bg-blue-50' : ''
            )}
          >
            {tasks.map((task, index) => (
              <TaskCard key={task.id} task={task} index={index} />
            ))}
            {provided.placeholder}
          </div>
        )}
      </Droppable>
    </div>
  );
};

export default Column;
