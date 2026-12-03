import nodemailer from "nodemailer";

export const emailConfigured = () => Boolean(process.env.EMAIL_SERVER_HOST && process.env.EMAIL_FROM);

type Mail = { to: string; subject: string; text: string };

/**
 * Envía por SMTP. Sin configuración no simula el envío: devuelve false y, solo en
 * desarrollo, imprime el mensaje en la consola del servidor para poder probar.
 */
export async function sendMail(mail: Mail): Promise<boolean> {
  if (!emailConfigured()) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`\n[correo no configurado] Para: ${mail.to}\nAsunto: ${mail.subject}\n${mail.text}\n`);
    } else {
      console.warn("Correo no configurado: no se envió un mensaje transaccional");
    }
    return false;
  }
  const port = Number(process.env.EMAIL_SERVER_PORT || 587);
  const transport = nodemailer.createTransport({
    host: process.env.EMAIL_SERVER_HOST,
    port,
    secure: port === 465,
    auth: process.env.EMAIL_SERVER_USER
      ? { user: process.env.EMAIL_SERVER_USER, pass: process.env.EMAIL_SERVER_PASSWORD }
      : undefined,
  });
  await transport.sendMail({ from: process.env.EMAIL_FROM, ...mail });
  return true;
}

export const appUrl = (path = "") => `${(process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "")}${path}`;
