namespace HelpDesk.Api.Infrastructure;

/// <summary>Minimal Swagger UI page backed by the built-in OpenAPI document. Paste a JWT from /api/auth/login to try secured endpoints.</summary>
public static class SwaggerPage
{
    public const string Html = """
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>HR HelpDesk API</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5.17.14/swagger-ui.css" />
  <style>
    body { margin: 0; }
    #tokenbar { padding: 10px 16px; background: #0f2f33; color: #fff; font: 14px system-ui, sans-serif; display: flex; gap: 8px; align-items: center; }
    #tokenbar input { flex: 1; padding: 6px 8px; border-radius: 4px; border: 0; }
    #tokenbar button { padding: 6px 12px; border-radius: 4px; border: 0; cursor: pointer; }
  </style>
</head>
<body>
  <div id="tokenbar">
    <label for="jwt">JWT</label>
    <input id="jwt" data-testid="swagger-jwt" placeholder="Paste the token returned by POST /api/auth/login" />
    <button id="save" data-testid="swagger-save">Use token</button>
  </div>
  <div id="ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5.17.14/swagger-ui-bundle.js"></script>
  <script>
    const key = 'swagger_jwt';
    const input = document.getElementById('jwt');
    input.value = sessionStorage.getItem(key) || '';
    document.getElementById('save').onclick = () => sessionStorage.setItem(key, input.value.trim());
    SwaggerUIBundle({
      url: '/openapi/v1.json',
      dom_id: '#ui',
      requestInterceptor: (req) => {
        const t = sessionStorage.getItem(key);
        if (t) req.headers['Authorization'] = 'Bearer ' + t;
        return req;
      }
    });
  </script>
</body>
</html>
""";
}
