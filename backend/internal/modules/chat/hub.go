package chat

import (
	"sync"

	"github.com/google/uuid"
)

// SellerUpdateEvent notifies admins or users about seller application/status changes in realtime.
type SellerUpdateEvent struct {
	SellerID string `json:"seller_id"`
	ShopName string `json:"shop_name"`
	Status   string `json:"status"`
	Message  string `json:"message"`
}

// StreamEvent represents a realtime chat payload pushed over SSE.
type StreamEvent struct {
	Type         string             `json:"type"`
	Conversation *Conversation      `json:"conversation,omitempty"`
	Message      *Message           `json:"message,omitempty"`
	RmaUpdate    *RmaUpdateEvent    `json:"rma_update,omitempty"`
	SellerUpdate *SellerUpdateEvent `json:"seller_update,omitempty"`
}

// RmaUpdateEvent carries an RMA status change pushed to the customer.
type RmaUpdateEvent struct {
	RMACode string `json:"rma_code"`
	Status  string `json:"status"`
	Note    string `json:"note,omitempty"`
}

// Hub manages active SSE subscribers for storefront users, sellers, and admins.
type Hub struct {
	mu         sync.RWMutex
	adminSubs  map[chan StreamEvent]struct{}
	userSubs   map[uuid.UUID]map[chan StreamEvent]struct{}
	sellerSubs map[uuid.UUID]map[chan StreamEvent]struct{}
}

// NewHub constructs an initialized SSE Hub.
func NewHub() *Hub {
	return &Hub{
		adminSubs:  make(map[chan StreamEvent]struct{}),
		userSubs:   make(map[uuid.UUID]map[chan StreamEvent]struct{}),
		sellerSubs: make(map[uuid.UUID]map[chan StreamEvent]struct{}),
	}
}

// SubscribeAdmin registers a channel for all incoming customer and admin chat events.
func (h *Hub) SubscribeAdmin() (chan StreamEvent, func()) {
	ch := make(chan StreamEvent, 32)
	h.mu.Lock()
	h.adminSubs[ch] = struct{}{}
	h.mu.Unlock()
	return ch, func() {
		h.mu.Lock()
		delete(h.adminSubs, ch)
		h.mu.Unlock()
	}
}

// SubscribeUser registers a channel for events belonging to userID.
func (h *Hub) SubscribeUser(userID uuid.UUID) (chan StreamEvent, func()) {
	ch := make(chan StreamEvent, 32)
	h.mu.Lock()
	if h.userSubs[userID] == nil {
		h.userSubs[userID] = make(map[chan StreamEvent]struct{})
	}
	h.userSubs[userID][ch] = struct{}{}
	h.mu.Unlock()
	return ch, func() {
		h.mu.Lock()
		if subs := h.userSubs[userID]; subs != nil {
			delete(subs, ch)
			if len(subs) == 0 {
				delete(h.userSubs, userID)
			}
		}
		h.mu.Unlock()
	}
}

// SubscribeSeller registers a channel for events belonging exclusively to sellerID.
func (h *Hub) SubscribeSeller(sellerID uuid.UUID) (chan StreamEvent, func()) {
	ch := make(chan StreamEvent, 32)
	h.mu.Lock()
	if h.sellerSubs[sellerID] == nil {
		h.sellerSubs[sellerID] = make(map[chan StreamEvent]struct{})
	}
	h.sellerSubs[sellerID][ch] = struct{}{}
	h.mu.Unlock()
	return ch, func() {
		h.mu.Lock()
		if subs := h.sellerSubs[sellerID]; subs != nil {
			delete(subs, ch)
			if len(subs) == 0 {
				delete(h.sellerSubs, sellerID)
			}
		}
		h.mu.Unlock()
	}
}

// PublishToSeller delivers a message strictly to the customer and the owning seller.
func (h *Hub) PublishToSeller(sellerID, userID uuid.UUID, conv *Conversation, msg *Message) {
	if h == nil {
		return
	}
	evt := StreamEvent{
		Type:         "message",
		Conversation: conv,
		Message:      msg,
	}
	h.mu.RLock()
	defer h.mu.RUnlock()
	for ch := range h.userSubs[userID] {
		select {
		case ch <- evt:
		default:
		}
	}
	if sellerID != uuid.Nil {
		for ch := range h.sellerSubs[sellerID] {
			select {
			case ch <- evt:
			default:
			}
		}
	}
}

// Publish broadcasts a chat event to the target user and all connected admins.
func (h *Hub) Publish(userID uuid.UUID, conv *Conversation, msg *Message) {
	if h == nil {
		return
	}
	evt := StreamEvent{
		Type:         "message",
		Conversation: conv,
		Message:      msg,
	}
	h.mu.RLock()
	defer h.mu.RUnlock()
	for ch := range h.adminSubs {
		select {
		case ch <- evt:
		default:
		}
	}
	for ch := range h.userSubs[userID] {
		select {
		case ch <- evt:
		default:
		}
	}
}

// PublishSellerUpdate pushes a seller application/approval update to admins and optionally the target user.
func (h *Hub) PublishSellerUpdate(userID uuid.UUID, sellerID, shopName, status, message string) {
	if h == nil {
		return
	}
	evt := StreamEvent{
		Type: "seller_update",
		SellerUpdate: &SellerUpdateEvent{
			SellerID: sellerID,
			ShopName: shopName,
			Status:   status,
			Message:  message,
		},
	}
	h.mu.RLock()
	defer h.mu.RUnlock()
	for ch := range h.adminSubs {
		select {
		case ch <- evt:
		default:
		}
	}
	if userID != uuid.Nil {
		for ch := range h.userSubs[userID] {
			select {
			case ch <- evt:
			default:
			}
		}
	}
}

// PublishRmaUpdate pushes an RMA status change event to a specific user and all admins.
func (h *Hub) PublishRmaUpdate(userID uuid.UUID, rmaCode, status, note string) {
	if h == nil {
		return
	}
	evt := StreamEvent{
		Type: "rma_update",
		RmaUpdate: &RmaUpdateEvent{
			RMACode: rmaCode,
			Status:  status,
			Note:    note,
		},
	}
	h.mu.RLock()
	defer h.mu.RUnlock()
	for ch := range h.adminSubs {
		select {
		case ch <- evt:
		default:
		}
	}
	if userID != uuid.Nil {
		for ch := range h.userSubs[userID] {
			select {
			case ch <- evt:
			default:
			}
		}
	}
}

// PublishNotification tells a customer's, a shop's or the admins' open tabs to reload their bell.
func (h *Hub) PublishNotification(userID, sellerID uuid.UUID, admin bool) {
	if h == nil {
		return
	}
	h.mu.RLock()
	defer h.mu.RUnlock()
	targets := []map[chan StreamEvent]struct{}{h.userSubs[userID], h.sellerSubs[sellerID]}
	if admin {
		targets = append(targets, h.adminSubs)
	}
	for _, subs := range targets {
		for ch := range subs {
			select {
			case ch <- StreamEvent{Type: "notification"}:
			default:
			}
		}
	}
}
