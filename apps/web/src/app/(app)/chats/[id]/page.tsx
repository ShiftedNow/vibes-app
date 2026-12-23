"use client";
import { useParams } from "next/navigation";
import { ChatRoom } from "@/components/chat-room";
export default function Page() { const { id } = useParams<{ id: string }>(); return <ChatRoom key={id} id={id} />; }
