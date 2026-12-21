// Envuelve un handler async para propagar errores a errorHandler.
function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

// Valida req.body contra un schema de zod. Si falla -> 400 con el primer error.
// Si pasa, req.body queda sustituido por los datos parseados (con defaults/trim).
function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      const first = result.error.issues[0];
      return res.status(400).json({
        error: first ? `${first.path.join('.')}: ${first.message}` : 'Datos invalidos',
      });
    }
    req.body = result.data;
    return next();
  };
}

// Parsea un :id de ruta como entero positivo. Devuelve null si no es valido.
function parseIdParam(raw) {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

module.exports = { asyncHandler, validateBody, parseIdParam };
