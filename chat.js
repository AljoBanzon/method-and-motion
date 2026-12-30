(() => {
  const launch = document.querySelector('#mm-launch');
  const chat = document.querySelector('#mm-chat');
  const [minimize,close] = chat.querySelectorAll('.mm-bar button');
  const form = chat.querySelector('form');
  const send = form.querySelector('button');
  const status = chat.querySelector('#mm-status strong');
  const result = chat.querySelector('#mm-result');
  const retry = chat.querySelector('#mm-retry');
  const thread = chat.querySelector('.mm-thread');
  let widget, token, requestId, previous, busy = false, generation = 0;

  function show(text) {
    result.textContent = text;
    result.focus({preventScroll:true});
    thread.scrollTop = thread.scrollHeight;
  }

  function removeCheck() {
    token = '';
    send.disabled = true;
    if (widget !== undefined) window.turnstile.remove(widget);
    widget = undefined;
  }

  function loadChallenge() {
    if (window.turnstile) return Promise.resolve();
    return new Promise((resolve,reject) => {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      const timer = setTimeout(reject,15000);
      script.onload = () => { clearTimeout(timer); resolve(); };
      script.onerror = () => { clearTimeout(timer); reject(); };
      document.head.append(script);
    });
  }

  async function verify() {
    const current = ++generation;
    removeCheck();
    retry.hidden = true;
    try {
      const res = await fetch('/api/config',{cache:'no-store',signal:AbortSignal.timeout(10000)});
      if (!res.ok) throw Error();
      const {siteKey,stage} = await res.json();
      if (current !== generation) return;
      status.textContent = stage === 'production' ? 'Email inquiries · Replies by email' :
        'Staging · Use synthetic test details only';
      if (!siteKey) throw Error();
      await loadChallenge();
      if (current !== generation) return;
      const failed = () => {
        if (current !== generation || busy) return;
        token = '';
        send.disabled = true;
        retry.hidden = false;
        result.textContent = 'Verification unavailable. Please retry.';
        return true;
      };
      widget = window.turnstile.render('#mm-check',{
        sitekey:siteKey, action:'inquiry', size:'compact', theme:'light',
        'response-field':false, retry:'never',
        callback(value) {
          if (current !== generation || busy) return;
          token = value;
          send.disabled = false;
          retry.hidden = true;
        },
        'expired-callback':failed, 'error-callback':failed, 'timeout-callback':failed
      });
    } catch {
      if (current !== generation) return;
      status.textContent = 'Unavailable · Sending disabled';
      retry.hidden = false;
      result.textContent = 'Could not load verification. Check your connection and retry.';
    }
  }

  function clear() {
    generation++;
    removeCheck();
    form.reset();
    form.hidden = false;
    result.textContent = '';
    status.textContent = 'Checking availability…';
    previous = requestId = undefined;
    thread.scrollTop = 0;
  }

  launch.hidden = false;
  launch.addEventListener('click',() => {
    chat.showModal();
    if (widget === undefined && !token && !form.hidden && !busy) verify();
  });
  minimize.onclick = () => chat.close();
  close.onclick = () => {
    if (!busy) { clear(); chat.close(); }
  };
  retry.onclick = () => { result.textContent = ''; verify(); };
  form.onsubmit = async event => {
    event.preventDefault();
    if (busy || !token || form.hidden) return;
    const payload = Object.fromEntries(new FormData(form));
    for (const key in payload) {
      payload[key] = payload[key].trim();
      if (!payload[key]) { form.elements.namedItem(key).focus(); return; }
    }
    const signature = JSON.stringify(payload);
    if (signature !== previous) requestId = crypto.randomUUID();
    previous = signature;
    const check = token;
    const attempt = generation;
    busy = true;
    token = '';
    close.disabled = true;
    for (const control of form.elements) control.disabled = true;
    send.textContent = 'Sending…';
    result.textContent = '';
    let failure = 'Receipt not confirmed. Check your connection and retry with the same details.';
    try {
      const response = await fetch('/api/inquiries',{
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...payload,client_request_id:requestId,turnstile_token:check}),
        signal:AbortSignal.timeout(18000)
      });
      if (response.status === 429) failure = 'Too many attempts. Wait one minute before retrying.';
      if (response.status === 400 || response.status === 413) failure = 'Check the email, required fields and message length.';
      if (response.status === 403) failure = 'Verification failed. Please verify again.';
      if (![200,201].includes(response.status)) throw Error();
      const {inquiry_id:id} = await response.json();
      if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)) throw Error();
      if (attempt !== generation) return;
      removeCheck();
      previous = requestId = undefined;
      form.reset();
      form.hidden = true;
      show('Thank you for contacting Method & Motion.\nYour inquiry has been received. Our team will review your message and get back to you.\n\nReference: '+id);
    } catch {
      if (attempt === generation) { show(failure); verify(); }
    } finally {
      busy = false;
      close.disabled = false;
      send.textContent = 'Send inquiry';
      for (const control of form.elements) control.disabled = control === send;
    }
  };
  window.addEventListener('pagehide',() => { clear(); chat.close(); });
  window.addEventListener('pageshow',event => { if (event.persisted) location.reload(); });
})();
