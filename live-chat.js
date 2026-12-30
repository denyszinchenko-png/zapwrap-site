/* Zap Wrap Naples: first-party launcher for the owner-approved Tawk.to chat.
   No third-party chat code is requested before an explicit start-chat action.
   EN and ES widgets share one property/inbox. Never forward form values. */
(function () {
  "use strict";
  if (window.zwLiveChatInstalled || !document.body) return;
  window.zwLiveChatInstalled = true;
  var property = "6b3518ae9f782e43d5ac1cf2";
  var widget = { en: "default", es: "1kb3mpsle" };
  var copy = {
    en: { button:"Chat with us", newMessage:"New chat message", greeting:"Chat with Zap Wrap", intro:"Questions about a wrap? Write to the studio here. Denys will reply when available.",
      privacy:"Live chat is provided by Tawk.to. Start chat to load its service and share chat messages and technical visit data with it. No information from your inspection form is sent automatically.",
      start:"Start chat", cancel:"Close", loading:"Opening chat…", error:"Chat is temporarily unavailable. You can still contact the studio.", fallback:"Request an inspection", policy:"Privacy Policy" },
    es: { button:"Chatea con nosotros", newMessage:"Nuevo mensaje de chat", greeting:"Habla con Zap Wrap", intro:"¿Preguntas sobre un wrap? Escribe al estudio aquí. Denys te responderá cuando esté disponible.",
      privacy:"El chat usa Tawk.to. Al iniciar, se carga el servicio y se comparten con él tus mensajes y datos técnicos de visita. No enviamos automáticamente los datos del formulario de inspección.",
      start:"Iniciar chat", cancel:"Cerrar", loading:"Abriendo chat…", error:"El chat no está disponible por ahora. Aún puedes contactar al estudio.", fallback:"Solicitar una inspección", policy:"Política de privacidad" }
  };
  function getLang() { return (document.documentElement.lang || "en").slice(0, 2) === "es" ? "es" : "en"; }
  var lang=getLang(), t=copy[lang], state="idle", opened=false, pending=false, timer;
  var css=document.createElement("link"); css.rel="stylesheet"; css.href="/live-chat.css?v=3";
  document.head.appendChild(css);
  var root=document.createElement("aside"); root.className="zw-live-chat"; root.setAttribute("aria-label",t.greeting);
  var button=document.createElement("button");button.type="button";button.className="zw-chat-launcher";button.setAttribute("aria-expanded","false");button.setAttribute("aria-controls","zw-chat-panel");
  var icon=document.createElement("span");icon.className="zw-chat-dot";icon.setAttribute("aria-hidden","true");
  var svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("focusable","false");
  var outline=document.createElementNS(svg.namespaceURI,"path");outline.setAttribute("d","M20.5 11.2a8.6 8.6 0 0 1-8.7 8.5 9.1 9.1 0 0 1-3.4-.7L4 21l1-4.5a8.5 8.5 0 0 1-1.8-5.3 8.7 8.7 0 0 1 17.3 0Z");outline.setAttribute("fill","none");outline.setAttribute("stroke","currentColor");outline.setAttribute("stroke-width","1.8");outline.setAttribute("stroke-linejoin","round");svg.append(outline);
  [8,12,16].forEach(function (x) {var c=document.createElementNS(svg.namespaceURI,"circle");c.setAttribute("cx",x);c.setAttribute("cy",11.5);c.setAttribute("r","1");c.setAttribute("fill","currentColor");svg.append(c);});
  icon.append(svg);
  var label=document.createElement("span");label.className="zw-chat-label";label.textContent=t.button;button.append(icon,label);
  var panel=document.createElement("section");panel.id="zw-chat-panel";panel.className="zw-chat-panel";panel.hidden=true;panel.setAttribute("aria-label",t.greeting);
  var heading=document.createElement("h2");heading.textContent=t.greeting;
  var intro=document.createElement("p");intro.textContent=t.intro;
  var notice=document.createElement("p");notice.className="zw-chat-notice";notice.textContent=t.privacy+" ";
  var link=document.createElement("a");link.href="/privacy.html";link.textContent=t.policy;notice.append(link);
  var status=document.createElement("p");status.className="zw-chat-status";status.setAttribute("role","status");status.hidden=true;
  var actions=document.createElement("div");actions.className="zw-chat-actions";
  var start=document.createElement("button");start.type="button";start.className="zw-chat-start";start.textContent=t.start;
  var close=document.createElement("button");close.type="button";close.className="zw-chat-close";close.textContent=t.cancel;
  var fallback=document.createElement("a");fallback.href=lang==="es"?"/es/#book":"/#book";fallback.textContent=t.fallback;fallback.hidden=true;
  actions.append(start,close);panel.append(heading,intro,notice,status,actions,fallback);root.append(panel,button);document.body.appendChild(root);
  function setPanel(show){panel.hidden=!show;root.classList.toggle("zw-chat-panel-open",show);button.setAttribute("aria-expanded",String(show));}
  function setStatus(text){status.textContent=text;status.hidden=!text;}
  function restoreLauncher(){opened=false;button.hidden=false;document.documentElement.classList.remove("zw-chat-expanded");}
  function applyLanguage(){
    if(state!=="idle")return;
    lang=getLang();t=copy[lang];root.setAttribute("aria-label",t.greeting);panel.setAttribute("aria-label",t.greeting);
    label.textContent=t.button;heading.textContent=t.greeting;intro.textContent=t.intro;notice.firstChild.textContent=t.privacy+" ";link.textContent=t.policy;
    start.textContent=t.start;close.textContent=t.cancel;fallback.textContent=t.fallback;fallback.href=lang==="es"?"/es/#book":"/#book";
  }
  new MutationObserver(applyLanguage).observe(document.documentElement,{attributes:true,attributeFilter:["lang"]});
  function openWidget(){
    if(state!=="ready"){pending=true;return;}
    pending=false;label.textContent=t.button;setPanel(false);
    var api=window.Tawk_API;
    try{ api.showWidget();api.maximize(); }catch(e){restoreLauncher();setPanel(true);setStatus(t.error);fallback.hidden=false;return;}
    opened=true;button.hidden=true;document.documentElement.classList.add("zw-chat-expanded");
  }
  function failed(){clearTimeout(timer);state="failed";restoreLauncher();start.disabled=true;setStatus(t.error);fallback.hidden=false;setPanel(true);}
  function loadChat(){
    if(state==="ready"){openWidget();return;}
    if(state==="loading"||state==="failed")return;
    applyLanguage();
    state="loading";pending=true;start.disabled=true;setStatus(t.loading);
    var api=window.Tawk_API=window.Tawk_API||{};
    api.customStyle={zIndex:1100};
    api.onLoad=function(){
      clearTimeout(timer);state="ready";start.disabled=false;setStatus("");
      if(pending) openWidget(); else {try{api.hideWidget();}catch(e){} restoreLauncher();}
    };
    api.onChatMaximized=function(){opened=true;setPanel(false);button.hidden=true;document.documentElement.classList.add("zw-chat-expanded");};
    api.onChatMinimized=function(){restoreLauncher();try{api.hideWidget();}catch(e){}};
    api.onChatHidden=function(){restoreLauncher();};
    api.onChatMessageAgent=function(){if(!opened){label.textContent=t.newMessage;button.setAttribute("aria-live","polite");}};
    window.Tawk_LoadStart=new Date();
    var script=document.createElement("script");script.async=true;script.charset="UTF-8";script.crossOrigin="anonymous";
    script.src="https://embed.tawk.to/"+property+"/"+widget[lang];
    script.onerror=failed;
    timer=setTimeout(function(){if(state==="loading")failed();},18000);
    document.head.appendChild(script);
  }
  button.addEventListener("click",function(){
    if(state==="ready"){openWidget();return;}
    setPanel(panel.hidden);
  });
  start.addEventListener("click",loadChat);
  close.addEventListener("click",function(){pending=false;setPanel(false);button.focus();});
  root.addEventListener("keydown",function(e){if(e.key==="Escape"){pending=false;setPanel(false);button.focus();}});
  // The wide mobile launcher must not cover an inspection field. While the
  // form is visible, retain a 44px chat button in the left outside gutter;
  // the regular labelled launcher and chat panel return everywhere else.
  var inspection=document.getElementById("consult-form");
  if(inspection&&"IntersectionObserver" in window){
    var formArea=new IntersectionObserver(function(entries){
      root.classList.toggle("zw-chat-form-area",entries[0].isIntersecting);
    },{threshold:0});
    formArea.observe(inspection);
  }
  // Hide the launcher behind the existing analytics consent banner, without
  // making that separate consent a prerequisite for requesting support.
  var consent=document.querySelector(".consent");
  if(consent){
    function reflectConsent(){root.classList.toggle("zw-chat-cookie-notice",!consent.hidden&&getComputedStyle(consent).display!=="none");}
    new MutationObserver(reflectConsent).observe(consent,{attributes:true,attributeFilter:["hidden","class","style"]});
    reflectConsent();
  }
})();
