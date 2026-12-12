
import { client } from './neon.js';

const $ = (id) => document.getElementById(id);

const shopStorageKey = (email) =>
  `credtrack_shop_name_${String(email || '').trim().toLowerCase()}`;

function switchTab(tab) {
  const isLogin = tab === 'login';

  $('loginForm').classList.toggle('hidden', !isLogin);
  $('signupForm').classList.toggle('hidden', isLogin);

  $('loginTab').classList.toggle('active', isLogin);
  $('signupTab').classList.toggle('active', !isLogin);
}

$('loginTab').addEventListener('click', () => switchTab('login'));
$('signupTab').addEventListener('click', () => switchTab('signup'));

// SIGNUP
$('signupForm').addEventListener('submit', async function (e) {
  e.preventDefault();

  const shopName = $('signupShopName').value.trim();
  const email = $('signupEmail').value.trim();
  const password = $('signupPassword').value;
  const msg = $('signupMsg');

  if (!shopName || !email || !password) {
    msg.textContent = 'Shop name, email aur password required hain.';
    msg.className = 'msg error';
    return;
  }

  msg.textContent = 'Creating account...';
  msg.className = 'msg';

  try {
    const { error } = await client.auth.signUp.email({
      email,
      password,
      name: shopName
    });

    if (error) throw error;

    // Save shop name as a same-browser fallback.
    localStorage.setItem(shopStorageKey(email), shopName);

    msg.textContent = 'Account created! Please login.';
    msg.className = 'msg success';

    this.reset();

    setTimeout(() => switchTab('login'), 1200);

  } catch (err) {
    msg.textContent = err?.message || 'Signup failed';
    msg.className = 'msg error';

    console.error('Signup error:', err);
  }
});

// LOGIN
$('loginForm').addEventListener('submit', async function (e) {
  e.preventDefault();

  const email = $('loginEmail').value.trim();
  const password = $('loginPassword').value;
  const msg = $('loginMsg');

  if (!email || !password) {
    msg.textContent = 'Email aur password enter karo.';
    msg.className = 'msg error';
    return;
  }

  msg.textContent = 'Logging in...';
  msg.className = 'msg';

  try {
    const { error } = await client.auth.signIn.email({
      email,
      password
    });

    if (error) throw error;

    msg.textContent = 'Login successful! Redirecting...';
    msg.className = 'msg success';

    setTimeout(() => {
      window.location.href = 'dashboard.html';
    }, 500);

  } catch (err) {
    msg.textContent = err?.message || 'Login failed';
    msg.className = 'msg error';

    console.error('Login error:', err);
  }
});

// CHECK EXISTING SESSION
(async () => {
  try {
    const { data, error } = await client.auth.getSession();

    if (error) throw error;

    if (data?.session) {
      window.location.href = 'dashboard.html';
    }

  } catch (err) {
    console.error('Session check error:', err);
  }
})();
