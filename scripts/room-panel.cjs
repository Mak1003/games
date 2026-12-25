module.exports=party=>`
<section id="onlinePanel" hidden aria-label="Online play">
  <div id="lobby">
    <button class="primary" id="findMatch"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M7 10h6m-3-3v6"/></svg>${party?'Find players':'Find opponent'}</button>
    <small>Play ${party?'strangers':'a stranger'} · Text chat starts off</small>
    <div class="or"><span>${party?'or invite friends':'or play a friend'}</span></div>
    <button id="createRoom">Create private room</button>
    <form id="joinRoom">
      <input id="roomCode" aria-label="Room code" placeholder="Room code" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="12" required>
      <button>Join</button>
    </form>
    <small>${party?'2–4 players':'Two players'} · No sign-up · 3-hour room</small>
  </div>
  <div id="match" hidden>
    <div id="connection" role="status"></div>
    <div id="matchInfo" hidden><span id="round"></span><span id="peer"></span></div>
    <small id="searching" hidden>Looking for ${party?'players':'another player'} for up to one minute. Keep this tab open.</small>
    <div id="invite">
      <small>Send this code ${party?'to your friends':'to a friend'}</small>
      <strong id="codeText"></strong>
      <button id="copyRoom" class="primary">Copy invite link</button>
      <input hidden readonly aria-label="Invite link" id="inviteUrl">
    </div>
    <button id="rematch" class="primary" hidden>Rematch</button>
    <div id="chat" hidden>
      <div id="jungle" aria-hidden="true"></div>
      <div id="messages" role="log" aria-label="Recent messages"></div>
      <form id="sendText" hidden>
        <textarea id="chatText" rows="3" aria-label="Chat message" aria-describedby="chatHint" placeholder="Type a message…" enterkeyhint="send" autocomplete="off" maxlength="120" required></textarea>
        <div class="sendBar">
          <span id="chatCount">0 / 120</span>
          <button class="primary" disabled>Send<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 9-18 9 3-9zM6 12h14"/></svg></button>
        </div>
      </form>
      <details>
        <summary>Quick chat</summary>
        <div id="reactions"></div>
      </details>
      <div class="chatControls">
        <button id="enableText">Allow text chat</button>
        <button id="muteChat" aria-pressed="false">Mute</button>
      </div>
      <small id="chatHint"></small>
      <form id="reportForm" hidden>
        <small id="reportPreview"></small>
        <select id="reportReason" aria-label="Report reason"><option>Harassment</option><option>Spam</option><option>Unsafe content</option></select>
        <button id="submitReport">Report &amp; mute</button>
        <button id="cancelReport" type="button">Cancel</button>
      </form>
    </div>
    <div id="roomActions">
      <button id="resign" hidden>Resign</button>
      <button id="leaveRoom">Leave room</button>
    </div>
  </div>
  <small id="roomNote" role="status"></small>
</section>`;
