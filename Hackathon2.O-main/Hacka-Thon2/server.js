import express from "express";
import bodyParser from "body-parser";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";
import path from "path"; // Required for resolving file paths

// Load environment variables (like GEMINI_API_KEY) from .env file
dotenv.config();

// Initialize the GoogleGenAI client
const ai = new GoogleGenAI({}); 

const GEMINI_MODEL = "gemini-2.5-flash";

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware to parse incoming JSON requests
app.use(bodyParser.json());

// --- CRITICAL CONFIGURATION START ---

// 1. Resolve the root directory for serving files
const rootDir = path.resolve(path.dirname(new URL(import.meta.url).pathname));

// 2. Explicitly handle the root URL "/"
// This ensures that accessing http://localhost:3000/ always serves your dashboard (index.html)
app.get('/', (req, res) => {
    // We send the index.html file from the root directory
    res.sendFile(path.join(rootDir, 'index.html'));
});

// 3. Serves all other static files (CSS, JS, images, etc.)
app.use(express.static(rootDir));

// --- CRITICAL CONFIGURATION END ---


// Chat API Endpoint (This is the logic that talks to Gemini)
app.post("/api/chat", async (req, res) => {
    const userMessage = req.body.message;

    if (!userMessage) {
        return res.status(400).json({ reply: "No message provided." });
    }

    try {
        const response = await ai.models.generateContent({
            model: GEMINI_MODEL,
            contents: [{ role: "user", parts: [{ text: userMessage }] }],
            config: {
                systemInstruction: "You are a helpful AI chatbot assistant. Keep your answers concise and friendly. If the user asks a complex question, use simple language and provide structured, readable output using markdown."
            }
        });

        const botReply = response.text || "Sorry, I received an empty response from the AI.";

        res.json({ reply: botReply });

    } catch (error) {
        console.error("Server Error (Gemini API Call Failed):", error);
        res.status(500).json({ reply: "An internal server error occurred while processing the request." });
    }
});

// Start the server
app.listen(PORT, () => {
    console.log(`Server is running! Access the chat app at: http://localhost:${PORT}`);
});
