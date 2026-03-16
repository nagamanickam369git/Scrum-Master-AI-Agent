import React, { useState, useEffect } from "react";
import { DragDropContext, DropResult } from "@hello-pangea/dnd";
import { BoardData, Task } from "../types";
import Column from "./Column";
import { Layout, Plus, Search, Bell, Settings } from "lucide-react";
import ChatBot from "./ChatBot";
import TaskModal from "./TaskModal";
import axios from "axios";
import { io } from "socket.io-client";

const API_BASE = "http://localhost:7600/api";
const socket = io("http://localhost:7600");

const Board: React.FC = () => {
  const [data, setData] = useState<BoardData>({
    todo: [],
    inprogress: [],
    completed: [],
  });
  const [isReady, setIsReady] = useState(false);
  const [isConnected, setIsConnected] = useState(socket.connected);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeStatus, setActiveStatus] = useState<Task["status"]>("todo");

  const fetchTasks = async () => {
    try {
      const response = await axios.get(`${API_BASE}/tasks`);
      const tasks: Task[] = Array.isArray(response.data) ? response.data : [];
      const boardData: BoardData = {
        todo: tasks.filter((t) => t.status === "todo"),
        inprogress: tasks.filter((t) => t.status === "inprogress"),
        completed: tasks.filter((t) => t.status === "completed"),
      };
      setData(boardData);
    } catch (error) {
      console.error("Error fetching tasks:", error);
    } finally {
      setIsReady(true);
    }
  };

  useEffect(() => {
    fetchTasks();

    socket.on("connect", () => setIsConnected(true));
    socket.on("disconnect", () => setIsConnected(false));

    const handleUpdate = (tasks: Task[]) => {
      fetchTasks();
      // if (!Array.isArray(tasks)) return;
      // const boardData: BoardData = {
      //   todo: tasks.filter((t) => t.status === 'todo'),
      //   inprogress: tasks.filter((t) => t.status === 'inprogress'),
      //   completed: tasks.filter((t) => t.status === 'completed'),
      // };
      // setData(boardData);
    };

    socket.on("task_updated", handleUpdate);

    return () => {
      socket.off("connect");
      socket.off("disconnect");
      socket.off("task_updated", handleUpdate);
    };
  }, []);

  if (!isReady) {
    return (
      <div className="flex items-center justify-center h-screen bg-[#f1f5f9]">
        <div className="text-blue-600 animate-pulse text-xl font-bold">
          Loading Board...
        </div>
      </div>
    );
  }

  const onDragEnd = async (result: DropResult) => {
    const { destination, source, draggableId } = result;

    if (!destination) return;
    if (
      destination.droppableId === source.droppableId &&
      destination.index === source.index
    )
      return;

    // Optimistic UI Update
    const sourceColumn = [...data[source.droppableId as keyof BoardData]];
    const destColumn = [...data[destination.droppableId as keyof BoardData]];
    const [movedTask] = sourceColumn.splice(source.index, 1);

    if (source.droppableId !== destination.droppableId) {
      movedTask.status = destination.droppableId as Task["status"];
      // Update backend
      try {
        await axios.patch(`${API_BASE}/tasks/${draggableId}`, {
          status: movedTask.status,
        });
      } catch (error) {
        console.error("Error updating task status:", error);
        fetchTasks(); // Rollback
        return;
      }
    }

    if (source.droppableId === destination.droppableId) {
      sourceColumn.splice(destination.index, 0, movedTask);
      setData({ ...data, [source.droppableId]: sourceColumn });
    } else {
      destColumn.splice(destination.index, 0, movedTask);
      setData({
        ...data,
        [source.droppableId]: sourceColumn,
        [destination.droppableId]: destColumn,
      });
    }
  };

  const handleOpenModal = (status: Task["status"]) => {
    setActiveStatus(status);
    setIsModalOpen(true);
  };

  const handleCreateTask = async (
    title: string,
    description: string,
    priority: Task["priority"],
    status: Task["status"],
  ) => {
    try {
      await axios.post(`${API_BASE}/tasks`, {
        title,
        description,
        status,
        priority,
      });
    } catch (error) {
      console.error("Error creating task:", error);
    }
  };

  return (
    <div className="flex flex-col h-screen bg-[#f1f5f9] text-slate-800">
      {/* Navbar */}
      <header className="flex items-center justify-between px-8 py-4 border-b border-slate-300 bg-white/90 backdrop-blur-md sticky top-0 z-10">
        <div className="flex items-center gap-8">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-500/20">
              <Layout className="text-white" size={24} />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              TicketAssign
            </h1>
          </div>

          <div className="hidden md:flex items-center bg-white border border-slate-300 rounded-xl px-4 py-2 w-96 group focus-within:ring-2 focus-within:ring-blue-500/20 transition-all shadow-sm">
            <Search
              size={18}
              className="text-slate-400 group-focus-within:text-blue-500"
            />
            <input
              type="text"
              placeholder="Search tasks, members..."
              className="bg-transparent border-none focus:outline-none text-sm ml-3 w-full text-slate-700 placeholder:text-slate-400"
            />
          </div>
        </div>

        <div className="flex items-center gap-4">
          <button className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-all relative">
            <Bell size={20} />
            <span className="absolute top-2 right-2 w-2 h-2 bg-rose-500 rounded-full border-2 border-white" />
          </button>
          <button className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-all">
            <Settings size={20} />
          </button>
          <div className="h-8 w-px bg-slate-200 mx-2" />
          <button
            onClick={() => handleOpenModal("todo")}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-sm font-semibold transition-all shadow-lg shadow-blue-500/20 active:scale-95"
          >
            <Plus size={18} />
            <span>Create Ticket</span>
          </button>
        </div>
      </header>

      {/* Main Board Area - Centered columns */}
      <main className="flex-1 overflow-x-auto p-8 flex justify-center bg-[#cbd5e1]/30">
        <DragDropContext onDragEnd={onDragEnd}>
          <div className="flex gap-6 h-full items-start">
            <Column
              id="todo"
              title="To Do"
              tasks={data.todo}
              onAddTask={handleOpenModal}
            />
            <Column
              id="inprogress"
              title="In Progress"
              tasks={data.inprogress}
              onAddTask={handleOpenModal}
            />
            <Column
              id="completed"
              title="Completed"
              tasks={data.completed}
              onAddTask={handleOpenModal}
            />
          </div>
        </DragDropContext>
      </main>

      {/* Floating ChatBot */}
      <ChatBot isConnected={isConnected} />

      {/* Task Creation Modal */}
      <TaskModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleCreateTask}
        initialStatus={activeStatus}
      />
    </div>
  );
};

export default Board;
