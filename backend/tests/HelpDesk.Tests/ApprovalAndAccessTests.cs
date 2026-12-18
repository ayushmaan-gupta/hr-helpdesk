using HelpDesk.Application.Common;
using HelpDesk.Application.Rules;

namespace HelpDesk.Tests;

public class ApprovalPolicyTests
{
    [Fact]
    public void Requester_role_cannot_decide()
    {
        Assert.Throws<ForbiddenException>(() => ApprovalPolicy.EnsureCanDecide(Guid.NewGuid(), Roles.Requester, Guid.NewGuid()));
    }

    [Fact]
    public void Assignee_cannot_decide()
    {
        Assert.Throws<ForbiddenException>(() => ApprovalPolicy.EnsureCanDecide(Guid.NewGuid(), Roles.Assignee, Guid.NewGuid()));
    }

    [Theory]
    [InlineData(Roles.HrManager)]
    [InlineData(Roles.Admin)]
    public void Nobody_can_approve_their_own_request(string role)
    {
        var me = Guid.NewGuid();
        Assert.Throws<ForbiddenException>(() => ApprovalPolicy.EnsureCanDecide(me, role, me));
    }

    [Theory]
    [InlineData(Roles.HrManager)]
    [InlineData(Roles.Admin)]
    public void Manager_and_admin_can_decide_someone_elses_request(string role)
    {
        ApprovalPolicy.EnsureCanDecide(Guid.NewGuid(), role, Guid.NewGuid());
    }
}

public class RequestAccessPolicyTests
{
    private static readonly Guid Owner = Guid.NewGuid();
    private static readonly Guid Agent = Guid.NewGuid();

    [Fact]
    public void Owner_sees_their_request()
    {
        Assert.True(RequestAccessPolicy.CanView(Owner, Roles.Requester, new RequestAccessInfo(Owner, null, false, false)));
    }

    [Fact]
    public void Other_requester_does_not()
    {
        Assert.False(RequestAccessPolicy.CanView(Guid.NewGuid(), Roles.Requester, new RequestAccessInfo(Owner, null, false, false)));
    }

    [Fact]
    public void Confidential_request_is_hidden_from_other_assignees()
    {
        var info = new RequestAccessInfo(Owner, Agent, true, false);
        Assert.True(RequestAccessPolicy.CanView(Agent, Roles.Assignee, info));
        Assert.False(RequestAccessPolicy.CanView(Guid.NewGuid(), Roles.Assignee, info));
    }

    [Fact]
    public void Admin_sees_everything_including_confidential()
    {
        Assert.True(RequestAccessPolicy.CanView(Guid.NewGuid(), Roles.Admin, new RequestAccessInfo(Owner, Agent, true, false)));
    }

    [Fact]
    public void Hr_manager_sees_approval_requests_but_not_confidential_ones()
    {
        Assert.True(RequestAccessPolicy.CanView(Guid.NewGuid(), Roles.HrManager, new RequestAccessInfo(Owner, null, false, true)));
        Assert.False(RequestAccessPolicy.CanView(Guid.NewGuid(), Roles.HrManager, new RequestAccessInfo(Owner, null, true, true)));
        Assert.False(RequestAccessPolicy.CanView(Guid.NewGuid(), Roles.HrManager, new RequestAccessInfo(Owner, null, false, false)));
    }
}
