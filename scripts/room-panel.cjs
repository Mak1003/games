module.exports=`
<section id="onlinePanel" hidden aria-label="Online play">
  <div id="lobby">
    <button class="primary" id="createRoom">Create private room</button>
    <div class="or"><span>or join a friend</span></div>
    <form id="joinRoom">
      <input id="roomCode" aria-label="Room code" placeholder="Room code" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="12" required>
      <button>Join</button>
    </form>
    <small>Two players · No sign-up · 3-hour room</small>
  </div>
  <div id="match" hidden>
    <div id="connection" role="status"></div>
    <div id="invite">
      <small>Send this code to a friend</small>
      <strong id="codeText"></strong>
      <button id="copyRoom" class="primary">Copy invite link</button>
      <input hidden readonly aria-label="Invite link" id="inviteUrl">
    </div>
    <div id="chat" hidden>
      <div id="messages" role="log" aria-label="Recent quick messages"></div>
      <details>
        <summary>Quick chat</summary>
        <div id="reactions"></div>
      </details>
    </div>
    <button id="leaveRoom">Leave room</button>
  </div>
  <small id="roomNote" role="status"></small>
</section>`;
