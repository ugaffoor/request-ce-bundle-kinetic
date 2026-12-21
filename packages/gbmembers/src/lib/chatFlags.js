import { getAuth } from 'firebase/auth';
import { deleteDoc, doc, getDoc } from 'firebase/firestore';
import { getConversationStore, getFirebaseApp } from './firebase';

// One document per member whose orange flag was raised by a chat message in
// the BJJ Members app (markChatFlag there). Such a flag clears only when the
// chat is viewed, not when the member's profile is opened.
const CHAT_FLAGS_COLLECTION = 'chatFlags';

export const isChatFlag = async memberId => {
  const store = getConversationStore();
  if (!store || !memberId) {
    return false;
  }
  try {
    await getAuth(getFirebaseApp()).authStateReady();
    const snap = await getDoc(doc(store, CHAT_FLAGS_COLLECTION, memberId));
    return snap.exists();
  } catch (e) {
    // Not readable (chat not signed in): treated as an SMS or email flag.
    console.warn('[chat flags] could not check', memberId, e);
    return false;
  }
};

export const clearChatFlag = async memberId => {
  const store = getConversationStore();
  if (!store || !memberId) {
    return;
  }
  try {
    await deleteDoc(doc(store, CHAT_FLAGS_COLLECTION, memberId));
  } catch (e) {
    console.warn('[chat flags] could not clear', memberId, e);
  }
};
