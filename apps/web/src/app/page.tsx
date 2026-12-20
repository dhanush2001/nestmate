export default function Home() {
  return (
    <main className="wrap">
      <div className="brand">nestmate</div>
      <section className="hero">
        <h1>Find a roommate you can actually trust.</h1>
        <p>
          Have a room to fill, or need a place? Swipe through verified people, see exactly how well your
          habits line up, and only chat once you both say yes.
        </p>
        <div className="row" style={{ marginTop: 24 }}>
          <a className="btn primary" href="/app">Open the web app</a>
          <a className="btn ghost" href="#download">Get the mobile app</a>
        </div>
      </section>
      <div className="grid">
        <div className="card"><h3>Verified people</h3><p>Email and phone confirmed for everyone, plus a government ID and live selfie check for the verified badge.</p></div>
        <div className="card"><h3>Rooms and seekers</h3><p>List your spare room, look for a place, or team up with another seeker to find one together.</p></div>
        <div className="card"><h3>Real compatibility</h3><p>Sleep schedule, cleanliness, guests, pets, budget and move-in dates, with the reasons shown.</p></div>
        <div className="card"><h3>Private by design</h3><p>Nobody sees who liked them. Messages open only after a mutual match. Block or report in one tap.</p></div>
      </div>
      <p id="download" className="muted" style={{ marginTop: 48 }}>
        Use it in your browser, add it to your phone&apos;s home screen, or get the iOS and Android app. Your account,
        matches and messages are the same everywhere.
      </p>
      <p className="muted" style={{ fontSize: 14 }}><a href="/privacy">Privacy Policy</a> · <a href="/terms">Terms</a> · <a href="/admin">Staff</a></p>
    </main>
  );
}
