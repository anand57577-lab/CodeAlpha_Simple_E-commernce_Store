document.addEventListener("DOMContentLoaded", async () => {
  const currentYear = document.getElementById("currentYear");
  if (currentYear) currentYear.textContent = new Date().getFullYear();

  const nav = document.querySelector(".site-nav");
  if (!nav) return;

  try {
    const response = await getCurrentUser();
    const user = response.data;
    const signIn = nav.querySelector('a[href="/login.html"]');
    if (signIn) {
      signIn.textContent = user.name;
      signIn.href = user.role === "ADMIN" ? "/admin.html" : "/orders.html";
    }
    const logout = document.createElement("a");
    logout.href = "#";
    logout.className = "site-nav__link";
    logout.textContent = "Logout";
    logout.addEventListener("click", async (event) => {
      event.preventEvent?.();
      event.preventDefault();
      try {
        await logoutUser();
      } finally {
        sessionStorage.removeItem("customerLoginVerified");
        sessionStorage.removeItem("adminLoginVerified");
        sessionStorage.removeItem("adminDisplayName");
        sessionStorage.removeItem("adminDisplayEmail");
        window.location.reload();
      }
    });
    nav.appendChild(logout);
  } catch {
    const signIn = nav.querySelector('a[href="/login.html"]');
    if (signIn) signIn.textContent = "Sign in";
  }
});
