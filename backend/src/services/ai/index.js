module.exports = {
  provider: require('./provider'),
  embeddings: require('./embeddingService'),
  duplicates: require('./duplicateService'),
  synthesis: require('./synthesisService'),
  evaluation: require('./evaluationService'),
  reviewAssistant: require('./reviewAssistantService'),
  impact: require('./impactService'),
};
