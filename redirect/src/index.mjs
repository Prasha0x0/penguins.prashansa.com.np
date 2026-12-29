export default {
  fetch(request) {
    const url = new URL(request.url);
    url.protocol = 'https:';
    url.host = 'penguins.prashansa.com.np';
    return Response.redirect(url.href, 301);
  },
};
