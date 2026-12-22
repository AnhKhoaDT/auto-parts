package chat

import (
	"context"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"
)

// Service orchestrates support chat operations and realtime SSE broadcasts.
type Service struct {
	repo *Repository
	hub  *Hub
}

// NewService constructs a chat Service with an initialized SSE Hub.
func NewService(repo *Repository) *Service {
	return &Service{repo: repo, hub: NewHub()}
}

// Hub returns the realtime SSE hub for subscribing to chat updates.
func (s *Service) Hub() *Hub {
	return s.hub
}

// GetMyChat returns the user's conversation and paginated recent messages, optionally marking read.
func (s *Service) GetMyChat(ctx context.Context, userID uuid.UUID, markRead bool, before *time.Time, limit int) (*Conversation, []Message, bool, error) {
	convID, err := s.repo.EnsureConversation(ctx, userID)
	if err != nil {
		return nil, nil, false, err
	}
	if markRead {
		if err := s.repo.MarkReadByUser(ctx, convID); err != nil {
			return nil, nil, false, err
		}
	}
	conv, err := s.repo.GetConversationByID(ctx, convID)
	if err != nil {
		return nil, nil, false, err
	}
	msgs, hasMore, err := s.repo.ListMessages(ctx, convID, before, limit)
	if err != nil {
		return nil, nil, false, err
	}
	return conv, msgs, hasMore, nil
}

const maxMessageRunes = 2000

// SendUserMessage posts a customer or garage message and broadcasts it via SSE.
func (s *Service) SendUserMessage(ctx context.Context, userID uuid.UUID, in SendMessageInput) (*Message, error) {
	content := strings.TrimSpace(in.Content)
	if content == "" {
		return nil, fmt.Errorf("message content is required")
	}
	if utf8.RuneCountInString(content) > maxMessageRunes {
		return nil, fmt.Errorf("message content must be at most %d characters", maxMessageRunes)
	}
	convID, err := s.repo.EnsureConversation(ctx, userID)
	if err != nil {
		return nil, err
	}
	var replyPreview string
	if in.ReplyToID != nil {
		replyPreview = s.repo.GetReplyPreview(ctx, convID, *in.ReplyToID)
	}
	msg, err := s.repo.AppendMessage(ctx, convID, &userID, "USER", "TEXT", content, strings.TrimSpace(in.OrderCode), nil, in.ReplyToID, replyPreview)
	if err != nil {
		return nil, err
	}
	if conv, cErr := s.repo.GetConversationByID(ctx, convID); cErr == nil {
		s.hub.Publish(userID, conv, msg)
	}
	return msg, nil
}

// SendOrderCard posts an automated order summary card and broadcasts it via SSE.
func (s *Service) SendOrderCard(ctx context.Context, userID uuid.UUID, snap OrderSnapshot) error {
	convID, err := s.repo.EnsureConversation(ctx, userID)
	if err != nil {
		return err
	}
	msg, err := s.repo.AppendMessage(ctx, convID, &userID, "SYSTEM", "ORDER_CARD", snap.OrderCode, snap.OrderCode, &snap, nil, "")
	if err != nil {
		return err
	}
	if conv, cErr := s.repo.GetConversationByID(ctx, convID); cErr == nil {
		s.hub.Publish(userID, conv, msg)
	}
	return nil
}

// ListAdminConversations returns support threads for the Admin inbox.
func (s *Service) ListAdminConversations(ctx context.Context, filter, search string) ([]Conversation, error) {
	return s.repo.ListAdminConversations(ctx, filter, search)
}

// GetAdminMessages returns paginated recent messages for a conversation and resets admin unread count.
func (s *Service) GetAdminMessages(ctx context.Context, convID uuid.UUID, before *time.Time, limit int) (*Conversation, []Message, bool, error) {
	if before == nil {
		if err := s.repo.MarkReadByAdmin(ctx, convID); err != nil {
			return nil, nil, false, err
		}
	}
	conv, err := s.repo.GetConversationByID(ctx, convID)
	if err != nil {
		return nil, nil, false, err
	}
	msgs, hasMore, err := s.repo.ListMessages(ctx, convID, before, limit)
	if err != nil {
		return nil, nil, false, err
	}
	return conv, msgs, hasMore, nil
}

// SendAdminMessage posts an Admin reply and broadcasts it via SSE.
func (s *Service) SendAdminMessage(ctx context.Context, adminID, convID uuid.UUID, in SendMessageInput) (*Message, error) {
	content := strings.TrimSpace(in.Content)
	if content == "" {
		return nil, fmt.Errorf("message content is required")
	}
	if utf8.RuneCountInString(content) > maxMessageRunes {
		return nil, fmt.Errorf("message content must be at most %d characters", maxMessageRunes)
	}
	var replyPreview string
	if in.ReplyToID != nil {
		replyPreview = s.repo.GetReplyPreview(ctx, convID, *in.ReplyToID)
	}
	msg, err := s.repo.AppendMessage(ctx, convID, &adminID, "ADMIN", "TEXT", content, strings.TrimSpace(in.OrderCode), nil, in.ReplyToID, replyPreview)
	if err != nil {
		return nil, err
	}
	if conv, cErr := s.repo.GetConversationByID(ctx, convID); cErr == nil {
		s.hub.Publish(conv.UserID, conv, msg)
	}
	return msg, nil
}
