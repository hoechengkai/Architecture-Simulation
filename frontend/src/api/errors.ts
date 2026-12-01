export class SimulationResponseError extends Error {
  constructor() {
    super('badResponse')
    this.name = 'SimulationResponseError'
  }
}
