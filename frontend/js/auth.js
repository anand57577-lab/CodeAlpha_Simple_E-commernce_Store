document.addEventListener("DOMContentLoaded", () => {
  const registerForm = document.getElementById("registerForm");
  const loginForm = document.getElementById("loginForm");

  if (registerForm) {
    registerForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const message = document.getElementById("registerMessage");
      const data = Object.fromEntries(new FormData(registerForm));
      if (data.password !== data.confirmPassword) {
        message.textContent = "Passwords do not match.";
        return;
      }
      try {
        message.textContent = "Creating account...";
        await registerUser(data);
        message.textContent = "Account created. Redirecting...";
        window.location.href = "/login.html";
      } catch (error) {
        message.textContent = error.message;
      }
    });
  }

  if (loginForm) {
    loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const message = document.getElementById("loginMessage");
      const data = Object.fromEntries(new FormData(loginForm));
      try {
        message.textContent = "Signing in...";
        sessionStorage.removeItem("customerLoginVerified");
        sessionStorage.removeItem("adminLoginVerified");
        sessionStorage.removeItem("adminDisplayName");
        sessionStorage.removeItem("adminDisplayEmail");
        await loginUser(data);
        const profile = await getCurrentUser();
        if (profile.data.role === "ADMIN") {
          sessionStorage.setItem("adminLoginVerified", "true");
          sessionStorage.setItem("adminDisplayName", profile.data.name);
          sessionStorage.setItem("adminDisplayEmail", profile.data.email);
        } else {
          sessionStorage.setItem("customerLoginVerified", "true");
        }
        const requested = new URLSearchParams(window.location.search).get("redirect");
        const destination = requested ? new URL(requested, window.location.origin) : null;
        window.location.href = destination && destination.origin === window.location.origin
          ? destination.pathname + destination.search + destination.hash
          : profile.data.role === "ADMIN" ? "/admin.html" : "/products.html";
      } catch (error) {
        message.textContent = error.message;
      }
    });
  }
});