import { Playfair_Display, Poppins } from "next/font/google";

// The member app's own type, loaded only inside /app and on its offline page: Poppins for reading
// and controls, Playfair Display (italic) for scripture.
export const poppins = Poppins({ variable: "--font-poppins", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
export const playfair = Playfair_Display({ variable: "--font-playfair", subsets: ["latin"], style: ["normal", "italic"] });
