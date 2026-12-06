import { useCallback, useEffect, useMemo, useState } from 'react';

const API = (import.meta.env.VITE_API_BASE_URL || 'https://voyage-3-m1r1.onrender.com').replace(/\/$/, '');
const stored = (key) => { try { return localStorage.getItem(key) || ''; } catch { return ''; } };
const save = (key, value) => { try { localStorage.setItem(key, value); } catch { /* storage is optional */ } };
const pretty = (value) => value ? String(value).replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()) : 'Status unavailable';

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API}${path}`, {
      ...options,
      headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
    });
  } catch {
    throw new Error('Could not reach the event service. Check your connection and try again.');
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error || `Request failed (${response.status}).`);
  return payload;
}

function Icon({ name, size = 18 }) {
  const paths = {
    compass: <><circle cx="12" cy="12" r="9"/><path d="m15.8 8.2-2.4 5.2-5.2 2.4 2.4-5.2 5.2-2.4Z"/></>,
    ticket: <><path d="M3 8V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3a3 3 0 0 0 0 6v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3a3 3 0 0 0 0-6Z"/><path d="M13 5v2m0 4v2m0 4v2"/></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
    arrow: <><path d="M7 17 17 7M7 7h10v10"/></>,
    search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></>,
    close: <><path d="m18 6-12 12M6 6l12 12"/></>,
    sparkle: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z"/><path d="m19 14 1.2 2.8L23 18l-2.8 1.2L19 22l-1.2-2.8L15 18l2.8-1.2L19 14Z"/></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/></>,
    pin: <><path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

function App() {
  const [events, setEvents] = useState([]);
  const [activeEvent, setActiveEvent] = useState(null);
  const [registrations, setRegistrations] = useState([]);
  const [attendees, setAttendees] = useState([]);
  const [userId, setUserId] = useState(() => stored('campuspulse-user-id'));
  const [organizerId, setOrganizerId] = useState(() => stored('campuspulse-organizer-id'));
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All events');
  const [view, setView] = useState('discover');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState('');

  const loadEvents = useCallback(async () => {
    setLoading(true); setError('');
    try { const result = await request('/api/events'); setEvents(Array.isArray(result) ? result : []); }
    catch (reason) { setError(reason.message); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { loadEvents(); }, [loadEvents]);
  useEffect(() => { save('campuspulse-user-id', userId); }, [userId]);
  useEffect(() => { save('campuspulse-organizer-id', organizerId); }, [organizerId]);

  const visibleEvents = useMemo(() => events.filter((event) => {
    const matchesQuery = `${event.title || ''} ${event.status || ''}`.toLowerCase().includes(query.toLowerCase());
    const matchesFilter = filter === 'All events' || String(event.status || '').toLowerCase() === filter.toLowerCase();
    return matchesQuery && matchesFilter;
  }), [events, query, filter]);
  const openCount = events.filter((event) => ['open', 'published', 'active'].includes(String(event.status || '').toLowerCase())).length;

  async function showEvent(id) {
    setError(''); setBusy(true);
    try { setActiveEvent(await request(`/api/events/${encodeURIComponent(id)}`)); }
    catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }
  async function register(id) {
    if (!userId.trim()) { setNotice({ type: 'error', text: 'Add your user ID in My tickets before registering.' }); setView('tickets'); return; }
    setBusy(true); setNotice(null);
    try {
      await request('/api/registrations', { method: 'POST', body: JSON.stringify({ user_id: userId.trim(), event_id: id }) });
      setNotice({ type: 'success', text: 'You’re on the list. Your registration is confirmed.' });
      if (userId.trim()) await loadRegistrations(userId.trim(), false);
    } catch (reason) { setNotice({ type: 'error', text: reason.message }); }
    finally { setBusy(false); }
  }
  async function loadRegistrations(id = userId, announce = true) {
    if (!id.trim()) { setNotice({ type: 'error', text: 'Enter your user ID to see your registrations.' }); return; }
    setBusy(true); setError('');
    try { const result = await request(`/api/me/registrations?user_id=${encodeURIComponent(id.trim())}`); setRegistrations(Array.isArray(result) ? result : []); if (announce) setNotice(null); }
    catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }
  async function loadAttendees(event) {
    if (!organizerId.trim()) { setNotice({ type: 'error', text: 'Enter the event organizer ID to view its attendee list.' }); return; }
    setBusy(true); setError('');
    try { const result = await request(`/api/events/${encodeURIComponent(event.id)}/registrations?organizer_id=${encodeURIComponent(organizerId.trim())}`); setAttendees(Array.isArray(result) ? result : []); setActiveEvent(event); setView('organizer'); setNotice(null); }
    catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }

  return <div className="app-shell">
    <header className="topbar"><a className="brand" href="#discover" onClick={() => setView('discover')}><span className="brand-mark"><Icon name="sparkle" size={19}/></span><span className="brand-name">CampusPulse<span className="brand-dot">.</span><small>THE CAMPUS EVENT HUB</small></span></a>
      <nav className="main-nav" aria-label="Main navigation">
        <button className={view === 'discover' ? 'nav-link selected' : 'nav-link'} onClick={() => { setView('discover'); setActiveEvent(null); }}>Discover</button>
        <button className={view === 'tickets' ? 'nav-link selected' : 'nav-link'} onClick={() => { setView('tickets'); loadRegistrations(); }}><Icon name="ticket" size={16}/> My tickets</button>
        <button className={view === 'organizer' ? 'nav-link selected' : 'nav-link'} onClick={() => setView('organizer')}><Icon name="users" size={16}/> Organizer</button>
      </nav>
      <a className="header-cta" href="#events" onClick={() => { setView('discover'); setActiveEvent(null); }}>Explore events <Icon name="arrow" size={15}/></a>
    </header>

    <main>
      {view === 'discover' && <>
        {!activeEvent ? <>
          <section className="hero">
            <div className="hero-copy"><span className="eyebrow"><i/> YOUR CAMPUS, IN FULL COLOR</span><h1>Make room for<br/><em>something great.</em></h1><p>Big ideas, new friends, and stories worth telling. Find the events that make campus feel like yours.</p><div className="hero-actions"><a className="button button-dark" href="#events">Find your next thing <Icon name="arrow" size={16}/></a><button className="text-link" onClick={() => { setView('tickets'); loadRegistrations(); }}>See my tickets <span>→</span></button></div><div className="hero-proof"><span className="avatar-stack"><b>A</b><b>M</b><b>J</b></span><span><strong>{events.length ? `${events.length} events to explore` : 'Your next favorite event'}</strong><small>All happening around your campus</small></span></div></div>
            <div className="hero-art" aria-label="Illustration of a lively campus event"><div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><div className="sun-disc"/><div className="art-star star-one">✳</div><div className="art-star star-two">✦</div><div className="art-note note-one">GOOD<br/>ENERGY</div><div className="art-note note-two">✷</div><div className="art-stage"><div className="stage-window"/><div className="stage-arch"/><div className="stage-person person-a"><i/><b/></div><div className="stage-person person-b"><i/><b/></div><div className="stage-person person-c"><i/><b/></div><div className="stage-plant">✦</div><div className="stage-floor"/></div><div className="art-caption"><span>01 / MAKE IT A MOMENT</span><b>Find your people. Find your thing.</b></div></div>
          </section>
          <section className="stats-strip"><div><b>{events.length.toString().padStart(2, '0')}</b><span>EVENTS TO EXPLORE</span></div><div><b>{openCount.toString().padStart(2, '0')}</b><span>OPEN FOR REGISTRATION</span></div><div className="strip-message">The best campus memories<br/><i>start with a “why not?”</i></div></section>
          <section className="events-section" id="events"><div className="section-heading"><div><span className="eyebrow">THE CAMPUS CALENDAR</span><h2>Find your <em>next thing.</em></h2></div><span className="event-count">{visibleEvents.length} {visibleEvents.length === 1 ? 'event' : 'events'} <span>↘</span></span></div>
            <div className="event-tools"><label className="search-box"><Icon name="search" size={18}/><input aria-label="Search events" placeholder="Search events or status..." value={query} onChange={(event) => setQuery(event.target.value)}/>{query && <button aria-label="Clear search" onClick={() => setQuery('')}><Icon name="close" size={15}/></button>}</label><div className="filter-group">{['All events', 'Open', 'Closed'].map((item) => <button key={item} className={filter === item ? 'filter-chip active' : 'filter-chip'} onClick={() => setFilter(item)}>{item}</button>)}</div></div>
            {error && <div className="inline-alert error-alert"><span>{error}</span><button onClick={loadEvents}>Try again</button></div>}
            {loading ? <div className="loading-grid"><div/><div/><div/></div> : visibleEvents.length ? <div className="event-grid">{visibleEvents.map((event, index) => <EventCard key={event.id} event={event} index={index} onOpen={() => showEvent(event.id)}/>)}</div> : <div className="empty-state"><span className="empty-icon"><Icon name="calendar" size={23}/></span><h3>{events.length ? 'No events match that search.' : 'Your campus is warming up.'}</h3><p>{events.length ? 'Try a different title or status filter.' : 'There are no events to show just yet. Check back soon.'}</p>{events.length > 0 && <button className="text-link" onClick={() => { setQuery(''); setFilter('All events'); }}>Clear filters →</button>}</div>}
          </section>
        </> : <EventDetail event={activeEvent} busy={busy} notice={notice} onBack={() => setActiveEvent(null)} onRegister={() => register(activeEvent.id)}/>}</>}

      {view === 'tickets' && <section className="dashboard-section"><div className="section-heading"><div><span className="eyebrow">YOUR CAMPUS PLANS</span><h2>My <em>tickets.</em></h2></div><span className="event-count">{registrations.length} saved <span>↘</span></span></div><div className="identity-panel"><div><span className="field-label">YOUR USER ID</span><p>Use the ID attached to your account. No sign-in is required.</p></div><div className="identity-controls"><input aria-label="Your user ID" placeholder="Paste your user UUID" value={userId} onChange={(event) => setUserId(event.target.value)}/><button className="button button-dark" disabled={busy} onClick={() => loadRegistrations()}>Load tickets <Icon name="arrow" size={15}/></button></div></div>{notice && <div className={`inline-alert ${notice.type === 'error' ? 'error-alert' : 'success-alert'}`}>{notice.text}</div>}{error && <div className="inline-alert error-alert">{error}</div>}{registrations.length ? <div className="registration-list">{registrations.map((registration) => { const event = registration.events || {}; return <article className="registration-row" key={registration.id}><span className="ticket-icon"><Icon name="ticket" size={21}/></span><div className="registration-info"><span className="eyebrow">CONFIRMED · {new Date(registration.created_at).toLocaleDateString()}</span><h3>{event.title || 'Campus event'}</h3><span>{pretty(event.status)}{event.capacity ? ` · ${event.capacity} spots` : ''}</span></div><button className="icon-button" aria-label="View event" onClick={() => showEvent(event.id)}><Icon name="arrow"/></button></article>; })}</div> : <div className="empty-state"><span className="empty-icon"><Icon name="ticket" size={23}/></span><h3>{userId ? 'No tickets just yet.' : 'Your plans live here.'}</h3><p>{userId ? 'Explore events and register for something you love.' : 'Add your user ID above to bring your registrations into view.'}</p><button className="text-link" onClick={() => setView('discover')}>Explore campus events →</button></div>}</section>}

      {view === 'organizer' && <section className="dashboard-section"><div className="section-heading"><div><span className="eyebrow">FOR THE PEOPLE WHO BRING US TOGETHER</span><h2>Organizer <em>desk.</em></h2></div><span className="event-count">ATTENDEE LOOKUP <span>↘</span></span></div><div className="identity-panel"><div><span className="field-label">ORGANIZER ID</span><p>Enter your organizer ID to open attendee lists for your events.</p></div><div className="identity-controls"><input aria-label="Organizer ID" placeholder="Paste your organizer UUID" value={organizerId} onChange={(event) => setOrganizerId(event.target.value)}/><button className="button button-dark" onClick={() => save('campuspulse-organizer-id', organizerId)}>Save ID <Icon name="arrow" size={15}/></button></div></div>{error && <div className="inline-alert error-alert">{error}</div>}{notice && <div className="inline-alert error-alert">{notice.text}</div>}<div className="organizer-list-heading"><h3>Your event attendee lists</h3><span>{events.length} events</span></div>{events.length ? <div className="organizer-event-list">{events.map((event) => <article className="organizer-event" key={event.id}><div className="mini-calendar"><span>EVENT</span><b>{String(event.title || 'E').slice(0, 1).toUpperCase()}</b></div><div className="organizer-event-copy"><h3>{event.title || 'Untitled event'}</h3><span className={`status status-${String(event.status || 'unknown').toLowerCase()}`}>{pretty(event.status)}</span></div><button className="button button-outline" disabled={busy} onClick={() => loadAttendees(event)}>View attendees <Icon name="arrow" size={14}/></button></article>)}</div> : <div className="empty-state"><h3>No events available.</h3><p>Events will appear here when they are published.</p></div>}{activeEvent && <div className="attendees-panel"><div className="section-heading"><div><span className="eyebrow">ATTENDEE LIST</span><h2>{activeEvent.title}</h2></div><button className="icon-button" onClick={() => setActiveEvent(null)} aria-label="Close attendee list"><Icon name="close"/></button></div>{attendees.length ? attendees.map((person) => <div className="attendee-row" key={person.id}><span className="attendee-avatar">{(person.users?.email || person.user_id || '?').slice(0, 1).toUpperCase()}</span><div><strong>{person.users?.email || person.user_id}</strong><small>{person.users?.role || 'Attendee'} · registered {person.created_at ? new Date(person.created_at).toLocaleDateString() : ''}</small></div></div>) : <div className="empty-inline">No registrations for this event yet.</div>}</div>}</section>}
    </main>
    <footer className="footer"><a className="brand" href="#discover" onClick={() => setView('discover')}><span className="brand-mark"><Icon name="sparkle" size={17}/></span><span className="brand-name">CampusPulse<span className="brand-dot">.</span></span></a><span>Made for the moments between classes.</span><span>FIND YOUR PEOPLE. FIND YOUR THING.</span></footer>
  </div>;
}

function EventCard({ event, index, onOpen }) {
  const palettes = ['coral', 'lilac', 'mint', 'gold'];
  const palette = palettes[index % palettes.length];
  const isOpen = ['open', 'published', 'active'].includes(String(event.status || '').toLowerCase());
  return <article className="event-card"><button className={`event-art ${palette}`} onClick={onOpen} aria-label={`View ${event.title || 'event'}`}><span className="card-art-sun"/><span className="card-art-orbit"/><span className="card-art-label">CAMPUS / {String(index + 1).padStart(2, '0')}</span><span className="card-art-shape">{['✳', '✦', '◒', '✺'][index % 4]}</span><span className="card-art-bottom">GOOD THINGS HAPPEN HERE</span><span className="card-art-arrow"><Icon name="arrow" size={17}/></span></button><div className="event-card-content"><div className="card-meta"><span className={`status ${isOpen ? 'status-open' : 'status-closed'}`}><i/>{pretty(event.status)}</span>{event.capacity != null && <span>{event.capacity} spots</span>}</div><button className="event-title-button" onClick={onOpen}><h3>{event.title || 'Campus event'}</h3></button><div className="card-footer"><span><Icon name="pin" size={14}/> Campus community</span><button onClick={onOpen}>Details <span>↗</span></button></div></div></article>;
}

function EventDetail({ event, busy, notice, onBack, onRegister }) {
  const isOpen = ['open', 'published', 'active'].includes(String(event.status || '').toLowerCase());
  return <section className="detail-section"><button className="back-link" onClick={onBack}>← Back to all events</button><div className="detail-layout"><div className="detail-visual"><div className="detail-art-sun"/><div className="detail-art-star">✳</div><span>YOUR NEXT CAMPUS MOMENT</span><b>{String(event.title || 'E').slice(0, 1).toUpperCase()}</b></div><div className="detail-copy"><span className={`status ${isOpen ? 'status-open' : 'status-closed'}`}><i/>{pretty(event.status)}</span><span className="eyebrow">CAMPUS EVENT</span><h1>{event.title || 'Untitled event'}</h1><p>Find your people, try something new, and make this campus moment yours.</p><div className="detail-facts"><div><Icon name="calendar"/><span><small>EVENT STATUS</small><b>{pretty(event.status)}</b></span></div><div><Icon name="users"/><span><small>CAPACITY</small><b>{event.capacity ?? 'Not specified'}{event.capacity != null ? ' spots' : ''}</b></span></div></div>{notice && <div className={`inline-alert ${notice.type === 'error' ? 'error-alert' : 'success-alert'}`}>{notice.text}</div>}<button className="button button-dark detail-register" disabled={!isOpen || busy} onClick={onRegister}>{busy ? 'One moment…' : isOpen ? 'Save my spot' : 'Registration is closed'} <Icon name="arrow" size={16}/></button><small className="no-login-note">No account sign-in needed · your user ID is used for registration</small></div></div></section>;
}

export default App;
