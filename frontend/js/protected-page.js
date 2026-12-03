window.authReady = (async () => {
  const redirectToLogin = () => {
    sessionStorage.removeItem("customerLoginVerified");
    const requested = `${window.location.pathname}${window.location.search}`;
    window.location.replace(`/login.html?redirect=${encodeURIComponent(requested)}`);
    return false;
  };

  window.addEventListener("auth:required", redirectToLogin, { once: true });

  try {
    const response = await getCurrentUser();
    if (response.data.role !== "CUSTOMER") {
      sessionStorage.removeItem("customerLoginVerified");
      if (response.data.role === "ADMIN") {
        window.location.replace("/admin.html");
      } else {
        return redirectToLogin();
      }
      return false;
    }
    sessionStorage.setItem("customerLoginVerified", "true");
    return true;
  } catch {
    return redirectToLogin();
  }
})();
