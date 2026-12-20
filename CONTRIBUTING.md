# Contributing to CivicConnect AI

Thank you for contributing!

## Development Workflow
1. Fork the repository and create a feature branch (`git checkout -b feat/your-feature`).
2. Follow the setup instructions in `README.md`.
3. Ensure all checks pass before opening a Pull Request:
   - Backend: `cd backend && npm run lint && npm run test:coverage` (>= 80% coverage)
   - Frontend: `cd frontend && npx tsc --noEmit && npm run lint && npm test && npm run build`
4. Never commit `.env` files, API keys, or user-uploaded files in `backend/uploads/`.
