package chat

import "testing"

func TestNormalizeAcceptsOnlyOurImages(t *testing.T) {
	s := &Service{}
	s.SetImagePrefix("https://cdn.example/chat/")
	cases := []struct {
		in SendMessageInput
		ok bool
	}{
		{SendMessageInput{Content: " hi "}, true},
		{SendMessageInput{ImageURLs: []string{"https://cdn.example/chat/a.jpg", "https://cdn.example/chat/b.jpg"}}, true},
		{SendMessageInput{}, false},
		{SendMessageInput{ImageURLs: make([]string, maxImages+1)}, false},
		{SendMessageInput{ImageURLs: []string{"https://cdn.example/chat/a.jpg", "https://evil.example/a.jpg"}}, false},
		{SendMessageInput{ImageURLs: []string{"javascript:alert(1)"}}, false},
	}
	for _, c := range cases {
		if err := s.normalize(&c.in); (err == nil) != c.ok {
			t.Fatalf("%+v: ok=%v err=%v", c.in, c.ok, err)
		}
	}
}
