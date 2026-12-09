// CloudFront Function (runtime cloudfront-js-2.0), event type: viewer-request.
//
// Needed only when CloudFront reads from a *private* S3 bucket (REST origin + OAC).
// The REST origin does not resolve "/admin/ideas/" to "/admin/ideas/index.html" the way
// the S3 website endpoint does, so this function does it. The query string (?id=…) is kept.
function handler(event) {
  var request = event.request;
  var uri = request.uri;
  if (uri.endsWith('/')) {
    request.uri = uri + 'index.html';
  } else if (!uri.split('/').pop().includes('.')) {
    // "/admin/ideas" -> redirect to the canonical trailing-slash URL
    var qs = Object.keys(request.querystring || {}).map(function (k) {
      var v = request.querystring[k];
      return v.value ? k + '=' + v.value : k;
    }).join('&');
    return {
      statusCode: 301,
      statusDescription: 'Moved Permanently',
      headers: { location: { value: uri + '/' + (qs ? '?' + qs : '') } },
    };
  }
  return request;
}
