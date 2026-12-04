package chat

import (
	"context"
	"fmt"
	"strings"

	"github.com/google/uuid"
)

// Service orchestrates support chat operations and order-card notifications.
type Service struct {
	repo *Repository
}

// NewService constructs a chat Service.
func NewService(repo *Repository) *Service {
	return &Service{repo: repo}
}

// GetMyChat returns the user's support conversation and messages, optionally marking read.
func (s *Service) GetMyChat(ctx context.Context, userID uuid.UUID, markRead bool) (*Conversation, []Message, error) {
	convID, err := s.repo.EnsureConversation(ctx, userID)
	if err != nil {
		return nil, nil, err
	}
	if markRead {
		if err := s.repo.MarkReadByUser(ctx, convID); err != nil {
			return nil, nil, err
		}
	}
	conv, err := s.repo.GetConversationByID(ctx, convID)
	if err != nil {
		return nil, nil, err
	}
	msgs, err := s.repo.ListMessages(ctx, convID)
	if err != nil {
		return nil, nil, err
	}
	return conv, msgs, nil
}

// SendUserMessage posts a customer or garage message into their support thread.
func (s *Service) SendUserMessage(ctx context.Context, userID uuid.UUID, in SendMessageInput) (*Message, error) {
	content := strings.TrimSpace(in.Content)
	if content == "" {
		return nil, fmt.Errorf("message content is required")
	}
	convID, err := s.repo.EnsureConversation(ctx, userID)
	if err != nil {
		return nil, err
	}
	return s.repo.AppendMessage(ctx, convID, &userID, "USER", "TEXT", content, strings.TrimSpace(in.OrderCode), nil)
}

// SendOrderCard posts an automated order summary card into the user's support thread.
func (s *Service) SendOrderCard(ctx context.Context, userID uuid.UUID, snap OrderSnapshot) error {
	convID, err := s.repo.EnsureConversation(ctx, userID)
	if err != nil {
		return err
	}
	_, err = s.repo.AppendMessage(ctx, convID, &userID, "SYSTEM", "ORDER_CARD", snap.OrderCode, snap.OrderCode, &snap)
	return err
}

// ListAdminConversations returns support threads for the Admin inbox.
func (s *Service) ListAdminConversations(ctx context.Context, filter, search string) ([]Conversation, error) {
	return s.repo.ListAdminConversations(ctx, filter, search)
}

// GetAdminMessages returns a conversation's messages and resets admin unread count.
func (s *Service) GetAdminMessages(ctx context.Context, convID uuid.UUID) (*Conversation, []Message, error) {
	if err := s.repo.MarkReadByAdmin(ctx, convID); err != nil {
		return nil, nil, err
	}
	conv, err := s.repo.GetConversationByID(ctx, convID)
	if err != nil {
		return nil, nil, err
	}
	msgs, err := s.repo.ListMessages(ctx, convID)
	if err != nil {
		return nil, nil, err
	}
	return conv, msgs, nil
}

// SendAdminMessage posts a reply from Admin into a customer conversation.
func (s *Service) SendAdminMessage(ctx context.Context, adminID, convID uuid.UUID, in SendMessageInput) (*Message, error) {
	content := strings.TrimSpace(in.Content)
	if content == "" {
		return nil, fmt.Errorf("message content is required")
	}
	return s.repo.AppendMessage(ctx, convID, &adminID, "ADMIN", "TEXT", content, strings.TrimSpace(in.OrderCode), nil)
}
