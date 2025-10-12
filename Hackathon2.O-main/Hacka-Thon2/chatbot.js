// Chatbot wiring (safe to include on any page)
(function(){
  // Gemini API Configuration (keep the same key placeholder)
  const GEMINI_API_KEY = 'AIzaSyB_xJG_4DFe9ecDxrIqJj8gI9rOy11ROio';
  const GEMINI_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-pro:generateContent?key=${GEMINI_API_KEY}`;

  // Element lookups (guarded)
  const chatBtn = document.getElementById('chatbot-btn');
  const chatContainer = document.getElementById('chat-container');
  const chatMessages = document.getElementById('chat-messages');
  const userInput = document.getElementById('userInput');
  const sendBtn = document.getElementById('sendBtn');
  const closeBtn = document.getElementById('closeBtn');

  if (!chatBtn || !chatContainer || !chatMessages || !userInput || !sendBtn || !closeBtn) {
    // Not all chat elements are present — nothing to wire on this page.
    return;
  }

  const toggleChat = () => {
    const isHidden = chatContainer.style.display === 'none' || chatContainer.style.display === '';
    if (isHidden) {
      chatContainer.style.display = 'flex';
      userInput.focus();
      lucide.createIcons();
    } else {
      chatContainer.style.display = 'none';
    }
  };

  chatBtn.addEventListener('click', toggleChat);
  closeBtn.addEventListener('click', toggleChat);

  function appendMessage(sender, text) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${sender}`;
    if (sender === 'bot' && text === 'Thinking...') {
      messageDiv.innerHTML = `
        <div class="typing-indicator">
          <span></span>
          <span></span>
          <span></span>
        </div>
      `;
    } else {
      messageDiv.textContent = text;
    }
    chatMessages.appendChild(messageDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  async function callGeminiAPI(userMessage) {
    try {
      const response = await fetch(GEMINI_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: `You are Learnly AI Tutor, a helpful educational assistant for the Learnly platform. Provide clear, educational responses focused on learning and studying. Be concise but informative. Help students with academic subjects, study techniques, and learning strategies. User question: ${userMessage}` }] }] })
      });
      if (!response.ok) throw new Error(`API request failed with status ${response.status}`);
      const data = await response.json();
      if (data.candidates && data.candidates[0] && data.candidates[0].content) return data.candidates[0].content.parts[0].text;
      throw new Error('Invalid response format from Gemini API');
    } catch (err) {
      console.error('Gemini API Error:', err);
      return "I apologize, but I'm having trouble connecting to the AI service right now. Please try again later or check your API key configuration.";
    }
  }

  async function sendMessage() {
    const text = userInput.value.trim(); if (!text) return;
    appendMessage('user', text); userInput.value = '';
    userInput.disabled = true; sendBtn.disabled = true;
    appendMessage('bot', 'Thinking...');
    try {
      const botResponse = await callGeminiAPI(text);
      chatMessages.removeChild(chatMessages.lastChild);
      appendMessage('bot', botResponse);
    } catch (e) {
      console.error(e);
      chatMessages.removeChild(chatMessages.lastChild);
      appendMessage('bot', 'Sorry, I encountered an error. Please try again.');
    } finally {
      userInput.disabled = false; sendBtn.disabled = false; userInput.focus();
    }
  }

  sendBtn.addEventListener('click', sendMessage);
  userInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') sendMessage(); });
  lucide.createIcons();

})();
