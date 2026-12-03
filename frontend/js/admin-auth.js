document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("adminLoginForm");
  const status = document.getElementById("adminLoginStatus");

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    status.textContent = "Signing in...";
    const data = Object.fromEntries(new FormData(form));
    try {
      sessionStorage.removeItem("customerLoginVerified");
      sessionStorage.removeItem("adminLoginVerified");
      sessionStorage.removeItem("adminDisplayName");
      sessionStorage.removeItem("adminDisplayEmail");
      await loginUser(data);
      let profile;
      try {
        profile = await getCurrentUser();
      } catch {
        status.textContent = "Sign-in succeeded, but the session cookie is unavailable. Open the application using its configured URL and try again.";
        return;
      }

      if (profile.data.role !== "ADMIN") {
        status.textContent = "This account does not have administrator privileges.";
        await logoutUser();
        return;
      }
      sessionStorage.setItem("adminLoginVerified", "true");
      sessionStorage.setItem("adminDisplayName", profile.data.name);
      sessionStorage.setItem("adminDisplayEmail", profile.data.email);
      window.location.assign(new URL("/admin.html", window.location.origin));
    } catch (error) {
      status.textContent = error.message;
    }
  });
});
