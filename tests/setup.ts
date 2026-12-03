import { config } from "dotenv";
import { toTestUrl } from "../scripts/test-url";

config({ quiet: true });
// Nunca se prueba contra la base de desarrollo o producción.
process.env.DATABASE_URL = toTestUrl(process.env.DATABASE_URL);
process.env.DIRECT_URL = toTestUrl(process.env.DIRECT_URL);
process.env.EMAIL_SERVER_HOST = "";
