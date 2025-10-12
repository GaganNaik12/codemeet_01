(function(){
  // Lightweight initializer for AI Chat floating button and container
  // Ensures a single #openChatBtn exists and toggles chat containers across pages.
  function ensureButton(){
    let btn = document.getElementById('openChatBtn');
    if (!btn){
      btn = document.createElement('button');
      btn.id = 'openChatBtn';
      btn.className = 'floating-btn';
      btn.setAttribute('aria-label','Open chat');
      btn.innerHTML = '💬';
      document.body.appendChild(btn);
    }
    return btn;
  }

  function ensureContainer(){
    // prefer existing containers
    const existing = document.getElementById('chatContainer') || document.querySelector('.chat-container') || document.querySelector('#chat-container');
    if (existing) return existing;

    // create minimal container using ai-chat styles
    const c = document.createElement('div');
    c.className = 'ai-chat-container';
    c.id = 'aiChatContainer';
    c.innerHTML = `
      <div class="ai-chat-header">AI Tutor <div style="display:flex;gap:8px;align-items:center"><button id="aiMinBtn" style="background:#ffd54a;border:none;border-radius:8px;padding:6px 8px;cursor:pointer">▢</button><button id="aiCloseBtn" style="background:#ff6b6b;border:none;border-radius:8px;padding:6px 8px;color:white;cursor:pointer">✕</button></div></div>
      <div class="ai-chat-messages" id="aiChatMessages"></div>
      <div class="ai-chat-input">
        <textarea id="aiUserInput" placeholder="Ask me anything..." aria-label="chat input"></textarea>
        <button class="send" id="aiSendBtn">Send</button>
      </div>
      <div class="ai-chat-resizer" id="aiResizer"></div>
    `;
    document.body.appendChild(c);
    return c;
  }

  function toggle(container, btn){
    if (!container) return;
    const isVisible = container.style.display !== 'none' && container.style.display !== '';
    if (isVisible){
      container.style.display = 'none';
      if (btn) btn.style.display = 'flex';
    } else {
      container.style.display = 'flex';
      if (btn) btn.style.display = 'none';
      // focus input if present
      const ta = container.querySelector('textarea');
      if (ta) ta.focus();
    }
  }

  // wire events on DOM ready
  function init(){
    const btn = ensureButton();
    const container = ensureContainer();

    // If a legacy chatbot floating button exists, rewire it to use our unified button and hide it
    const legacyBtn = document.getElementById('chatbot-btn');
    if (legacyBtn) {
      legacyBtn.addEventListener('click', () => { btn.click(); });
      // hide the legacy button to avoid duplicates
      legacyBtn.style.display = 'none';
    }

    // If page already had a chat wrapper that hides/shows via classes, try to reuse its API
    const existingAPI = window.openChat || window.toggleChat;

    btn.addEventListener('click', function(){
      // Always prefer the floating ai chat container so the assistant opens as a floating window
      const aiChat = document.getElementById('aiChatContainer') || container;
      toggle(aiChat, btn);
    });

    // close button for our injected container
    const closeBtn = document.getElementById('aiCloseBtn');
    if (closeBtn) closeBtn.addEventListener('click', function(){
      const chatContainer = document.getElementById('aiChatContainer');
      if (chatContainer) chatContainer.style.display = 'none';
      const btn = document.getElementById('openChatBtn'); if (btn) btn.style.display = 'flex';
    });

    // minimize behavior
    const minBtn = document.getElementById('aiMinBtn');
    if (minBtn){
      minBtn.addEventListener('click', () => {
        const chatContainer = document.getElementById('aiChatContainer');
        if (!chatContainer) return;
        chatContainer.classList.toggle('minimized');
      });
    }

    // draggable header
    const header = document.querySelector('.ai-chat-header');
    const containerEl = document.getElementById('aiChatContainer');
    if (header && containerEl) {
      header.style.userSelect = 'none';
      let isDragging = false, startX=0, startY=0, startLeft=0, startTop=0;
      header.addEventListener('mousedown', (e)=>{
        isDragging = true;
        startX = e.clientX; startY = e.clientY;
        const rect = containerEl.getBoundingClientRect();
        startLeft = rect.left; startTop = rect.top;
        containerEl.style.right = 'auto'; containerEl.style.bottom = 'auto';
        containerEl.style.position = 'fixed';
      });
      window.addEventListener('mousemove', (e)=>{
        if (!isDragging) return;
        const dx = e.clientX - startX; const dy = e.clientY - startY;
        containerEl.style.left = (startLeft + dx) + 'px';
        containerEl.style.top = (startTop + dy) + 'px';
      });
      window.addEventListener('mouseup', ()=>{ isDragging = false; });
    }

    // resizer
    const resizer = document.getElementById('aiResizer');
    if (resizer && containerEl){
      let isResizing = false, rStartX=0, rStartY=0, startW=0, startH=0;
      resizer.addEventListener('mousedown', (e)=>{ e.preventDefault(); isResizing = true; rStartX = e.clientX; rStartY = e.clientY; const rect = containerEl.getBoundingClientRect(); startW = rect.width; startH = rect.height; });
      window.addEventListener('mousemove', (e)=>{ if (!isResizing) return; const dx = e.clientX - rStartX; const dy = e.clientY - rStartY; containerEl.style.width = Math.max(260, startW + dx) + 'px'; containerEl.style.height = Math.max(120, startH + dy) + 'px'; });
      window.addEventListener('mouseup', ()=>{ isResizing = false; });
    }

    // send handler for our injected chat
    const sendBtn = document.getElementById('aiSendBtn');
    if (sendBtn){
      sendBtn.addEventListener('click', function(){
        const ta = document.getElementById('aiUserInput');
        const messages = document.getElementById('aiChatMessages');
        if (!ta || !messages) return;
        const txt = ta.value.trim(); if (!txt) return;
        const userMsg = document.createElement('div'); userMsg.className = 'msg user'; userMsg.textContent = txt; messages.appendChild(userMsg);
        ta.value = '';
        const botMsg = document.createElement('div'); botMsg.className = 'msg bot'; botMsg.textContent = 'Thinking...'; messages.appendChild(botMsg);
        messages.scrollTop = messages.scrollHeight;
        // optional: send to local API if available
        (async function(){
          try{
            const res = await fetch('/chat', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ message: txt }) });
            if (res.ok){
              const data = await res.json();
              botMsg.textContent = data.reply || 'No reply';
            } else {
              botMsg.textContent = 'No response from server.';
            }
          } catch (e){
            botMsg.textContent = 'Offline (mock response).';
          }
        })();
      });
    }

    // if the page already has a chat open/close mechanism, keep it functional by toggling display
    // ensure the floating button is visible on pages where emotion tracker already has a button
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
