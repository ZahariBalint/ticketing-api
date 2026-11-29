import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { NewEventForm } from "@/components/NewEventForm/NewEventForm";

export default async function NewEventPage() {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (session.user.role !== "ROLE_ADMIN") redirect("/");
  return (
    <div className="shell page">
      <div className="page-title">
        <span className="eyebrow">Admin · események</span>
        <h1>Új esemény létrehozása</h1>
        <p>Add meg az esemény részleteit és a létrehozandó jegytípust.</p>
      </div>
      <NewEventForm />
    </div>
  );
}
