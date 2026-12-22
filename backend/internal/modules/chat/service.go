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

// SendOrderCard posts an automated order summary card into the user's ADMIN support thread.
func (s *Service) SendOrderCard(ctx context.Context, userID uuid.UUID, snap OrderSnapshot) error {
	return s.SendOrderCardToSeller(ctx, userID, uuid.Nil, snap)
}

// SendOrderCardToSeller posts an ORDER_CARD into the customer-seller thread (or ADMIN when sellerID is nil).
func (s *Service) SendOrderCardToSeller(ctx context.Context, userID, sellerID uuid.UUID, snap OrderSnapshot) error {
	var convID uuid.UUID
	var err error
	if sellerID != uuid.Nil {
		convID, err = s.repo.EnsureSellerConversation(ctx, userID, sellerID)
	} else {
		convID, err = s.repo.EnsureConversation(ctx, userID)
	}
	if err != nil {
		return err
	}
	msg, err := s.repo.AppendMessage(ctx, convID, &userID, "SYSTEM", "ORDER_CARD", snap.OrderCode, snap.OrderCode, &snap, nil, "")
	if err != nil {
		return err
	}
	if conv, cErr := s.repo.GetConversationByID(ctx, convID); cErr == nil {
		if sellerID != uuid.Nil {
			s.hub.PublishToSeller(sellerID, userID, conv, msg)
		} else {
			s.hub.Publish(userID, conv, msg)
		}
	}
	return nil
}

// ListUserConversations returns the user's Admin thread and all Seller threads.
func (s *Service) ListUserConversations(ctx context.Context, userID uuid.UUID) ([]Conversation, error) {
	if _, err := s.repo.EnsureConversation(ctx, userID); err != nil {
		return nil, err
	}
	return s.repo.ListUserConversations(ctx, userID)
}

// OpenSellerConversation ensures a customer-seller thread exists and returns it.
func (s *Service) OpenSellerConversation(ctx context.Context, userID, sellerID uuid.UUID) (*Conversation, error) {
	convID, err := s.repo.EnsureSellerConversation(ctx, userID, sellerID)
	if err != nil {
		return nil, err
	}
	return s.repo.GetConversationByID(ctx, convID)
}

// GetUserConversationMessages verifies userID owns convID and returns paginated messages.
func (s *Service) GetUserConversationMessages(ctx context.Context, userID, convID uuid.UUID, before *time.Time, limit int) (*Conversation, []Message, bool, error) {
	conv, err := s.repo.GetConversationByID(ctx, convID)
	if err != nil {
		return nil, nil, false, err
	}
	if conv.UserID != userID {
		return nil, nil, false, fmt.Errorf("forbidden")
	}
	if before == nil {
		_ = s.repo.MarkReadByUser(ctx, convID)
		conv.UnreadUserCount = 0
	}
	msgs, hasMore, err := s.repo.ListMessages(ctx, convID, before, limit)
	if err != nil {
		return nil, nil, false, err
	}
	return conv, msgs, hasMore, nil
}

// SendUserConversationMessage posts a customer message strictly inside a thread owned by userID.
func (s *Service) SendUserConversationMessage(ctx context.Context, userID, convID uuid.UUID, in SendMessageInput) (*Message, error) {
	content := strings.TrimSpace(in.Content)
	if content == "" || utf8.RuneCountInString(content) > maxMessageRunes {
		return nil, fmt.Errorf("invalid message content")
	}
	conv, err := s.repo.GetConversationByID(ctx, convID)
	if err != nil {
		return nil, err
	}
	if conv.UserID != userID {
		return nil, fmt.Errorf("forbidden")
	}
	var replyPreview string
	if in.ReplyToID != nil {
		replyPreview = s.repo.GetReplyPreview(ctx, convID, *in.ReplyToID)
	}
	msg, err := s.repo.AppendMessage(ctx, convID, &userID, "USER", "TEXT", content, strings.TrimSpace(in.OrderCode), nil, in.ReplyToID, replyPreview)
	if err != nil {
		return nil, err
	}
	if updatedConv, cErr := s.repo.GetConversationByID(ctx, convID); cErr == nil {
		if updatedConv.SellerID != nil {
			s.hub.PublishToSeller(*updatedConv.SellerID, userID, updatedConv, msg)
		} else {
			s.hub.Publish(userID, updatedConv, msg)
		}
	}
	return msg, nil
}

// ListSellerConversations returns threads scoped exclusively to sellerID.
func (s *Service) ListSellerConversations(ctx context.Context, sellerID uuid.UUID) ([]Conversation, error) {
	return s.repo.ListSellerConversations(ctx, sellerID)
}

// GetSellerConversationMessages verifies sellerID owns convID and returns messages.
func (s *Service) GetSellerConversationMessages(ctx context.Context, sellerID, convID uuid.UUID, before *time.Time, limit int) (*Conversation, []Message, bool, error) {
	conv, err := s.repo.GetConversationByID(ctx, convID)
	if err != nil {
		return nil, nil, false, err
	}
	if conv.SellerID == nil || *conv.SellerID != sellerID {
		return nil, nil, false, fmt.Errorf("forbidden")
	}
	if before == nil {
		_ = s.repo.MarkReadBySeller(ctx, convID)
		conv.UnreadSellerCount = 0
	}
	msgs, hasMore, err := s.repo.ListMessages(ctx, convID, before, limit)
	if err != nil {
		return nil, nil, false, err
	}
	return conv, msgs, hasMore, nil
}

// SendSellerMessage posts a reply from an approved seller inside their own conversation.
func (s *Service) SendSellerMessage(ctx context.Context, actorID, sellerID, convID uuid.UUID, in SendMessageInput) (*Message, error) {
	content := strings.TrimSpace(in.Content)
	if content == "" || utf8.RuneCountInString(content) > maxMessageRunes {
		return nil, fmt.Errorf("invalid message content")
	}
	conv, err := s.repo.GetConversationByID(ctx, convID)
	if err != nil {
		return nil, err
	}
	if conv.SellerID == nil || *conv.SellerID != sellerID {
		return nil, fmt.Errorf("forbidden")
	}
	var replyPreview string
	if in.ReplyToID != nil {
		replyPreview = s.repo.GetReplyPreview(ctx, convID, *in.ReplyToID)
	}
	msg, err := s.repo.AppendMessage(ctx, convID, &actorID, "SELLER", "TEXT", content, strings.TrimSpace(in.OrderCode), nil, in.ReplyToID, replyPreview)
	if err != nil {
		return nil, err
	}
	if updatedConv, cErr := s.repo.GetConversationByID(ctx, convID); cErr == nil {
		s.hub.PublishToSeller(sellerID, updatedConv.UserID, updatedConv, msg)
	}
	return msg, nil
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
