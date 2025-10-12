import express from "express";
import bodyParser from "body-parser";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai"; // Import the Google Gen AI SDK

// Load environment variables (like GEMINI_API_KEY) from .env file
dotenv.config();

// Initialize the GoogleGenAI client
// It automatically looks for the GEMINI_API_KEY in the environment variables
const ai = new GoogleGenAI({}); 

// Define the model to use
// gemini-2.5-flash is a fast and capable model for chat
const GEMINI_MODEL = "gemini-2.5-flash";

const app = express();

// Middleware to parse incoming JSON requests
app.use(bodyParser.json());

// Serves the static files (like index.html) from the current directory
app.use(express.static("."));

// Chat API Endpoint
app.post("/api/chat", async (req, res) => {
  const userMessage = req.body.message;

  if (!userMessage) {
    return res.status(400).json({ reply: "No message provided." });
  }

  try {
    // Use the chat.sendMessage method for a simple request
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [{ role: "user", parts: [{ text: userMessage }] }],
      config: {
        // System instruction is passed in the config
        systemInstruction: "You are a helpful AI chatbot assistant. Keep your answers concise and friendly."
      }
    });

    // Extract the bot's reply from the response
    const botReply = response.text || "Sorry, I received an empty response from the AI.";

    // Send the reply back to the client
    res.json({ reply: botReply });

  } catch (error) {
    console.error("Server Error (Gemini API Call Failed):", error);
    
    // Check for specific API key error
    if (error.message && error.message.includes("API_KEY_INVALID")) {
      return res.status(500).json({ reply: "⚠ Error: Invalid GEMINI_API_KEY. Please check your .env file." });
    }

    // Send a generic 500 status error message back to the client
    res.status(500).json({ 
      reply: `⚠ Error: Could not process request. Details: ${error.message.substring(0, 50)}...` 
    });
  }
});

const PORT = 3000;
app.listen(PORT, () => console.log(`🚀 Server running at http://localhost:${PORT}`));