import { auth, showLanding, showLogin } from '../store.js';

const PORTALS = [
  ['customer', '🍲', 'Customer', 'Explore the menu and order your favourites'],
  ['owner', '🏪', 'Owner', 'Manage your kitchen and restaurant'],
  ['delivery', '🛵', 'Delivery Partner', 'Accept deliveries and track your work']
];

export function Landing() {
  return (
    <>
      <section className="hero">
        <div className="badge">Fresh • Fast • Local</div>
        <h1>Good food.<br />Great moments.</h1>
        <p>Welcome to Sangam Fast Food. Choose your portal to continue.</p>
      </section>
      <div className="grid">
        {PORTALS.map(([role, icon, name, text]) => (
          <article className="card" key={role}>
            <h2>{icon} {name}</h2>
            <p>{text}</p>
            <button className="" onClick={() => showLogin(role)}>Continue</button>
          </article>
        ))}
      </div>
    </>
  );
}

export function Login({ role, signup }) {
  return (
    <form className="card form" onSubmit={e => { e.preventDefault(); auth(e.target, role, signup); }}>
      <h2>{role} {signup ? 'sign up' : 'login'}</h2>
      {signup && <label>Name<input name="name" required /></label>}
      <label>Email<input name="email" type="email" required /></label>
      <label>Password<input name="password" type="password" required /></label>
      <button>{signup ? 'Create account' : 'Sign in'}</button>
      <div className="row">
        {role === 'customer' && <button type="button" className="alt" onClick={() => showLogin('customer', !signup)}>{signup ? 'Sign in instead' : 'Create account'}</button>}
        <button type="button" className="alt" onClick={showLanding}>Back</button>
      </div>
    </form>
  );
}
