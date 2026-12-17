/** The observation binds every operation to one immutable root version. */
export class FeedbackDelivery {
  static for(editor) {
    const { address, resource, observation } = editor;
    if (!address || address.localPath.length || !["annotation", "page-feedback"].includes(resource?.kind)) return null;
    return observation?.delivery ? new FeedbackDelivery(observation) : null;
  }

  constructor(observation) {
    this.observation = observation;
    this.id = observation.snapshot.address.rootId;
    this.stamp = observation.snapshot.stamp;
    this.key = ["delivery", this.id, this.stamp];
  }

  receipt() { return this.observation.delivery(); }
  decide({ round, action, note = "", feedbackId }) {
    return this.observation.agentTaskDecision({ round, action, note, ...(feedbackId ? { feedbackId } : {}) });
  }

  async review(sharing) {
    const scope = Object.freeze({ images: sharing.images, react: sharing.react });
    const preview = await this.observation.previewSubmission(scope);
    return { ...preview, scope, send: () => this.observation.submit(scope) };
  }
}
