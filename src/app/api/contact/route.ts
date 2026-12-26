import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const { name, email, message } = await request.json();

  if (!name || !email || !message) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  // Visitors aren't signed in: submit_contact_message() checks the fields and an hourly cap.
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_contact_message", {
    p_name: String(name),
    p_email: String(email),
    p_message: String(message),
  });

  if (error) {
    const status = /too many/.test(error.message) ? 429 : /looks wrong|needed/.test(error.message) ? 400 : 500;
    return NextResponse.json({ error: status === 429 ? "Too many messages right now. Please try again later." : status === 400 ? "Please check your name, email and message." : "Failed to send message" }, { status });
  }

  return NextResponse.json({ success: true });
}
