import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Política de privacidad" };

const SECTIONS = [
  ["Quién trata sus datos", "Cada negocio afiliado es titular del banco de datos de sus clientes y decide su finalidad. LoyaltyHub actúa como encargado del tratamiento y presta la plataforma."],
  ["Qué datos se recogen", "Nombre, apellidos y teléfono. Correo, documento y fecha de nacimiento son opcionales. Se guarda el historial de compras, visitas, puntos y canjes del programa."],
  ["Para qué", "Para administrar el programa de fidelización. Las comunicaciones promocionales solo se envían con su consentimiento, que puede retirar en cualquier momento desde su perfil."],
  ["Sus derechos", "Puede ejercer los derechos de acceso, rectificación, cancelación y oposición (Ley N.° 29733 y su reglamento) solicitándolo al negocio donde está inscrito."],
  ["Seguridad y conservación", "Las contraseñas se guardan cifradas con Argon2id y los datos de cada negocio están aislados. Se conservan mientras exista la relación con el programa y los plazos legales aplicables."],
];

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-12">
      <Link href="/" className="text-sm text-primary hover:underline">← Inicio</Link>
      <h1 className="mt-4 text-2xl font-semibold">Política de privacidad</h1>
      <p className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
        Texto base de referencia. Debe revisarlo un asesor legal antes de usarse comercialmente.
      </p>
      {SECTIONS.map(([title, text]) => (
        <section key={title} className="mt-6">
          <h2 className="font-semibold">{title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{text}</p>
        </section>
      ))}
    </main>
  );
}
