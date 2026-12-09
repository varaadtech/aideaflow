const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const config = require('./config/env');
const swaggerUi = require('swagger-ui-express');
const routes = require('./routes');
const openapi = require('./docs/openapi');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();
app.disable('x-powered-by');
app.use(cors({ origin: config.clientOrigin.split(',').map((o) => o.trim()).filter(Boolean), credentials: true }));
app.use(express.json({ limit: '1mb' }));
if (config.nodeEnv !== 'test') app.use(morgan('dev'));

// API docs: Swagger UI at /api/docs, raw OpenAPI JSON at /api/docs.json
app.get('/api/docs.json', (req, res) => res.json(openapi));
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openapi, {
  customSiteTitle: 'IdeaLoop AI API docs',
  swaggerOptions: { persistAuthorization: true, docExpansion: 'none' },
}));

app.use('/api', routes);
app.use(notFound);
app.use(errorHandler);

module.exports = app;
