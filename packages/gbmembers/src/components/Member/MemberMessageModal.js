import React, { useEffect } from 'react';
import { ModalContainer, ModalDialog } from 'react-modal-dialog-react16';
import { ConversationsContainer } from '../send/Conversations';
import { inlineStyle } from './SMSModalContainer';

/**
 * The member's conversation, opened over their profile from the Message
 * button -- the same frame and close control as Send SMS, laid out like the
 * Messages page.
 *
 * The thread inside is the Conversations page itself, embedded: sending,
 * the pending bubble, the Tiny Champion safeguard and read marking all
 * behave exactly as they do on the full page, because they are the same
 * code.
 */
export const MemberMessageModal = ({
  memberItem,
  // A particular thread to show; without one, the chat with the member.
  conversationId,
  onClose,
}) => {
  // The profile behind the pop-up stays put while it is open.
  useEffect(() => {
    const page = document.documentElement;
    const overflow = page.style.overflow;
    page.style.overflow = 'hidden';
    return () => {
      page.style.overflow = overflow;
    };
  }, []);

  return (
    <div>
      <ModalContainer zIndex={1030}>
        <ModalDialog
          onClose={onClose}
          // 'auto', so the pop-up only scrolls on a screen too short to hold
          // the reply box; otherwise the chat is the one thing that scrolls.
          // Most of the screen, centred, to give the chat the room.
          style={{
            ...inlineStyle,
            top: '7%',
            left: '15%',
            width: '70%',
            height: '86%',
            overflowY: 'auto',
          }}
          dismissOnBackgroundClick={false}
          className="smsDialog conversationDialog"
        >
          {/* Laid out like the Messages page, without its name tab, so the
              chat gets the height. */}
          <div className="conversationsPage conversationsPopup">
            <ConversationsContainer
              memberId={conversationId ? null : memberItem.id}
              conversationId={conversationId}
              embedded
            />
          </div>
        </ModalDialog>
      </ModalContainer>
    </div>
  );
};
