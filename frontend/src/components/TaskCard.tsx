import React from "react";
import { Draggable } from "@hello-pangea/dnd";
import { Task } from "../types";
import { Calendar, User, MoreVertical, MessageSquare } from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface TaskCardProps {
  task: Task;
  index: number;
}

const priorityColors = {
  low: "bg-emerald-100 text-emerald-700",
  medium: "bg-amber-100 text-amber-700",
  high: "bg-rose-100 text-rose-700",
};

const TaskCard: React.FC<TaskCardProps> = ({ task, index }) => {
  return (
    <Draggable draggableId={task.id} index={index}>
      {(provided, snapshot) => (
        <div
          ref={provided.innerRef}
          {...provided.draggableProps}
          {...provided.dragHandleProps}
          className={cn(
            "p-4 mb-3 rounded-xl bg-white border border-slate-200 transition-all duration-200 group",
            snapshot.isDragging
              ? "shadow-2xl scale-105 z-50 ring-2 ring-blue-500/20"
              : "hover:border-blue-300 hover:shadow-md",
          )}
        >
          <div className="flex justify-between items-start mb-2">
            <div className="flex flex-col gap-1">
              <span className="text-[9px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                {task.id}
              </span>
              <span
                className={cn(
                  "text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider inline-block w-fit",
                  priorityColors[task.priority],
                )}
              >
                {task.priority}
              </span>
            </div>
            <button className="text-slate-400 hover:text-slate-600 transition-colors">
              <MoreVertical size={14} />
            </button>
          </div>

          <h4 className="text-sm font-bold text-slate-800 mb-1 group-hover:text-blue-600 transition-colors">
            {task.title}
          </h4>
          <p className="text-xs text-slate-500 line-clamp-2 mb-3 leading-relaxed">
            {task.description}
          </p>

          <div className="flex items-center justify-between mt-4 pt-3 border-t border-slate-100">
            <div className="flex -space-x-1">
              <div className="w-6 h-6 rounded-full bg-blue-100 flex items-center justify-center text-[10px] font-bold text-blue-700 ring-2 ring-white">
                {task.assignee ? task.assignee.charAt(0).toUpperCase() : "U"}
              </div>
            </div>

            <div className="flex items-center gap-3 text-slate-400">
              <div className="flex items-center gap-1">
                <MessageSquare size={12} />
                <span className="text-[10px]">2</span>
              </div>
              <div className="flex items-center gap-1">
                <Calendar size={12} />
                <span className="text-[10px]">
                  {new Date(task.createdAt).toLocaleDateString()}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </Draggable>
  );
};

export default TaskCard;
