
const admin = require("firebase-admin");
const { onCall, HttpsError } = require("firebase-functions/v2/https");

admin.initializeApp();
const db = admin.firestore();

exports.createRequest = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Login required");
  }

  const doc = await db.collection("serviceRequests").add({
    userId: request.auth.uid,
    status: "pending",
    createdAt: admin.firestore.FieldValue.serverTimestamp()
  });

  return { requestId: doc.id, status: "pending" };
});

exports.reviewRequest = onCall(async (request) => {
  if (!request.auth || request.auth.token.admin !== true) {
    throw new HttpsError("permission-denied", "Admin only");
  }

  const { requestId, decision } = request.data;

  if (!requestId || !["approved", "rejected"].includes(decision)) {
    throw new HttpsError("invalid-argument", "Invalid decision");
  }

  const ref = db.collection("serviceRequests").doc(requestId);

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists || snap.data().status !== "pending") {
      throw new HttpsError("failed-precondition", "Already reviewed");
    }
    tx.update(ref, {
      status: decision,
      reviewedAt: admin.firestore.FieldValue.serverTimestamp()
    });
  });

  return { status: decision };
});
