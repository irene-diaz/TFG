function notFound(req, res) {
  return res.status(404).json({ error: `Ruta no encontrada: ${req.method} ${req.originalUrl}` });
}

// Centraliza el formato { error } del API. Mapea errores conocidos de Postgres.
function errorHandler(err, req, res, next) {
  void next; // eslint-disable-line no-unused-vars
  if (err.code === '23505') {
    // unique_violation
    return res.status(409).json({ error: 'Email ya registrado' });
  }
  if (err.type === 'entity.parse.failed' || err instanceof SyntaxError) {
    return res.status(400).json({ error: 'JSON invalido' });
  }
  console.error(`[error] ${req.method} ${req.originalUrl}:`, err.message);
  return res.status(500).json({ error: 'Error interno del servidor' });
}

module.exports = { notFound, errorHandler };
